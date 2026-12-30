# Tactic MongoDB backup and recovery

Use this procedure to test a backup or inspect recovered data in isolation. It ends with the restored volume detached. Production cutover requires a separate plan for stopping writes, preserving the original volume, verifying the recovery time and rolling back.

**Never attach the production disk to the test host. Never delete a snapshot or recovery point during a drill.** Run only MongoDB. Do not start the Tactic stack, publish ports, join another replica set, or run `rs.initiate()`, `rs.reconfig()` or `--repair`.

## What to monitor

AWS Backup in `us-east-2` uses plan `tactic-ebs-weekly-monthly` and vault `tactic-backup-vault`. The `tactic-ebs-by-tag` selection depends on `Backup=true`. Check that tag whenever the production data volume changes. Keep journaling enabled and the journal and database files on the same volume.

| Rule | Start window (UTC) | Retention |
| --- | --- | --- |
| Daily | Every day, 09:00–10:00 | 14 days |
| Weekly | Sunday, 09:00–10:00 | 84 days |
| Monthly | First day of the month, 09:00–10:00 | 365 days |

Each rule allows 180 minutes for completion. [Overlapping windows](https://docs.aws.amazon.com/aws-backup/latest/devguide/plan-options-and-configuration.html) produce one backup with the longest applicable retention. A daily schedule can still lose roughly a day of changes. Choose the last known good point before an incident.

- EventBridge rule `tactic-backup-job-alerts` sends failed, expired, aborted and completed-with-message jobs in this vault to SNS topic `tactic-backup-alerts`.
- CloudWatch alarm `tactic-ebs-backup-overdue` uses the same topic after 30 consecutive hourly periods without a completed EBS backup. It counts **all EBS jobs in this vault**. If other volumes start using it, add a per-volume check. Confirm new email subscriptions through the AWS email.
- On an alert, open AWS Backup → Jobs in Ohio. Check the job ID, status message, volume tag, plan assignment, role and KMS access. Verify the newest completed point for the intended volume. Resolve the cause, arrange a replacement backup if needed, and verify that the next scheduled job completes.

## 1. Select a recovery point and prepare the host

Run the following **on your workstation** with the intended AWS profile. Record the account, source volume, recovery point ARN and timestamp. Verify the current data volume against the production inventory, especially after migrations.

```bash
export AWS_REGION=us-east-2
aws sts get-caller-identity
aws ec2 describe-volumes --filters Name=tag:Name,Values=tactic-data-volume \
  --query 'Volumes[].[VolumeId,State,Encrypted,Tags[?Key==`Backup`].Value]'
aws backup list-recovery-points-by-backup-vault \
  --backup-vault-name tactic-backup-vault --by-resource-type EBS \
  --query 'reverse(sort_by(RecoveryPoints[?Status==`COMPLETED`],&CreationDate))[:20].[CreationDate,ResourceArn,RecoveryPointArn]' \
  --output table
```

1. Use a dedicated Amazon Linux 2023 x86_64 Nitro instance with AVX, an encrypted root disk with at least 12 GiB free, no production IAM role, and only SSH from your current IP. The drill used a `t3.medium` with a 20 GiB root disk. Record its ID and Availability Zone.
2. For a routine drill, select a **scheduled** recovery point in AWS Backup → Backup vaults → `tactic-backup-vault`. Choose Restore, create a new encrypted EBS volume in the test host's zone, retain the original size or larger, and use the approved AWS Backup restore role. Wait for completion. For a manual snapshot use EC2 → Snapshots → Create volume from snapshot.
3. Record the **new** volume ID from the restore job. Check its source snapshot, zone and encryption in EC2. Label the temporary resources `tactic-mongo-restore-test`. Omit the production `Backup=true` tag on the test volume. Verify the host has only its root disk before attaching this new volume as `/dev/sdf` in EC2. Linux assigns a different NVMe name.
4. Compare the SSH host key fingerprint against the EC2 system log. Connect with `ssh -i /path/to/key.pem ec2-user@TEST_HOST`. Keep the private key on the workstation.

## 2. Prepare an isolated writable view

Run the remaining shell blocks in order in **one Bash session on the test instance**. Replace all three IDs before continuing. An error under `set -e` may close the session. If interrupted, reconnect and inspect the existing resources before resuming. Never blindly rerun setup or cleanup.

```bash
set -euo pipefail
instance=i-REPLACE_TEST
source_volume=vol-REPLACE_PRODUCTION
restore=vol-REPLACE_NEW
[[ $instance =~ ^i-[0-9a-f]{17}$ && $restore =~ ^vol-[0-9a-f]{17}$ ]]
[[ $source_volume =~ ^vol-[0-9a-f]{17}$ && $restore != "$source_volume" ]]
test "$(cat /sys/devices/virtual/dmi/id/board_asset_tag)" = "$instance"
grep -qw avx /proc/cpuinfo
lsblk -o NAME,SERIAL,SIZE,FSTYPE,RO,MOUNTPOINTS
dev=$(lsblk -dnp -o NAME,SERIAL | awk -v id="${restore/-/}" '$2==id {print $1}')
test -b "$dev"
test "$(lsblk -dnro FSTYPE "$dev")" = ext4
test -z "$(lsblk -nr -o MOUNTPOINT "$dev" | tr -d '[:space:]')"
sudo blockdev --setro "$dev"
test "$(sudo blockdev --getro "$dev")" = 1

sudo dnf install -y docker
sudo systemctl start docker
sudo docker pull mongo:5.0.32
sudo docker run --rm --network none --entrypoint mongod mongo:5.0.32 --version
df -h /
```

Expect `v5.0.32` for this backup generation. For newer deployments, verify the server version used at backup time before opening the data. The tested layout is a whole ext4 disk. Stop if the disk layout, ownership or path differs.

Use a disposable copy-on-write layer for ext4 and WiredTiger journal replay. Its backing file must stay on the test root disk. The mapping is temporary and cannot survive a reboot. Monitor `sudo dmsetup status "$map"` throughout the drill. Stop if it approaches capacity or reports `Invalid`. Rebuild a fresh view with more scratch space if necessary.

```bash
work=/var/tmp/tactic-recovery-$restore
map=tactic-view-$restore
mnt=$work/view
name=tactic-mongo-restore-test
sudo mkdir -m 700 "$work"
sudo mkdir "$mnt"
sudo fallocate -l 6G "$work/writes"
loop=$(sudo losetup --find --show "$work/writes")
sudo modprobe dm-snapshot
sudo dmsetup create "$map" --table "0 $(sudo blockdev --getsz "$dev") snapshot $dev $loop N 16"
sudo mount -t ext4 -o nodev,nosuid,noexec,noatime "/dev/mapper/$map" "$mnt"
test "$(sudo findmnt -n -o SOURCE --target "$mnt")" = "/dev/mapper/$map"
sudo test -f "$mnt/mongo/data/WiredTiger"
sudo test -d "$mnt/mongo/data/journal"
test "$(sudo stat -c '%u:%g' "$mnt/mongo/data")" = 999:1000
sudo dmsetup status "$map"
```

## 3. Start MongoDB and verify isolation

The saved single-member replica set uses `tactic-mongo` and `rs0`. Resolve that name to loopback, disable TTL deletion during the drill, and use the matching server binary. All recovery and election writes go to the disposable layer.

```bash
cid=$(sudo docker run -d --pull never --name "$name" --network none \
  --hostname tactic-mongo --add-host tactic-mongo:127.0.0.1 --restart=no \
  --user 999:1000 --cap-drop ALL --security-opt no-new-privileges \
  --mount "type=bind,src=$mnt/mongo/data,dst=/data/db" --tmpfs /data/configdb \
  --entrypoint mongod mongo:5.0.32 --dbpath /data/db --bind_ip 127.0.0.1 \
  --replSet rs0 --wiredTigerCacheSizeGB 1 --setParameter ttlMonitorEnabled=false)
sudo docker inspect -f '{{.HostConfig.NetworkMode}} {{json .HostConfig.PortBindings}}' "$cid"
sudo docker exec "$cid" cat /proc/net/dev
sudo docker logs --tail 20 "$cid"
```

Require network `none`, no port bindings and only `lo`. An unclean shutdown warning can occur with a live snapshot. Wait for checkpoint recovery, oplog replay, “Waiting for connections” and primary election. Repeat the logs command as needed. The first start can take minutes. If isolation fails, stop the container immediately. If recovery fails, preserve the diagnostics securely and investigate before trying a different point.

## 4. Check data without printing records

Run the following after startup. It checks the server, reads at most one document per application collection, validates two collections and their indexes, and checks chunk order and total length for one GridFS file. Log only aggregate results. This sample does not establish full database integrity.

```bash
sudo docker exec "$cid" mongo --norc --quiet --host 127.0.0.1 --port 27017 --eval "$(cat <<'JS'
var admin = db.getSiblingDB("admin");
var h = admin.runCommand({hello: 1});
assert.commandWorked(admin.runCommand({ping: 1}));
assert.eq("5.0.32", db.version());
assert.eq("wiredTiger", admin.serverStatus().storageEngine.name);
assert.eq("rs0", h.setName);
assert.eq(1, h.hosts.length);
assert(h.isWritablePrimary);
var nonempty = 0, empty = 0;
var databases = assert.commandWorked(admin.runCommand({listDatabases: 1, nameOnly: true}));
databases.databases.forEach(function(d) {
    if (["admin", "local", "config"].indexOf(d.name) >= 0) return;
    var u = db.getSiblingDB(d.name);
    u.getCollectionInfos({type: "collection"}).forEach(function(c) {
        if (c.name.startsWith("system.")) return;
        var cursor = u.getCollection(c.name).find({}, {_id: 1})
            .hint({$natural: 1}).limit(1).maxTimeMS(15000);
        if (cursor.hasNext()) nonempty++;
        else empty++;
    });
});
assert.gt(nonempty, 0);
printjson({nonempty: nonempty, empty: empty});
var tactic = db.getSiblingDB("tacticdb");
["user_collection", "fs.files"].forEach(function(name) {
    var result = assert.commandWorked(tactic.runCommand({validate: name, full: true}));
    assert(result.valid);
    assert.eq(0, result.errors.length);
    printjson({collection: name, valid: result.valid, warnings: result.warnings.length});
});
var file = tactic.getCollection("fs.files").findOne(
    {length: {$gt: 262144, $lt: 4194304}}, {_id: 1, length: 1, chunkSize: 1});
assert(file, "Choose another GridFS sample size if no file matches");
var bytes = 0, index = 0;
tactic.getCollection("fs.chunks").find({files_id: file._id}, {n: 1, data: 1})
    .sort({n: 1}).forEach(function(chunk) {
        assert.eq(index++, chunk.n);
        assert.eq(Math.min(file.chunkSize, file.length - bytes), chunk.data.length());
        bytes += chunk.data.length();
    });
assert.gt(index, 1);
assert.eq(file.length, bytes);
print("Recovery checks passed");
JS
)"
```

Require the success message. Investigate unexpected changes in counts, validation warnings or missing samples. Record the recovery point time, elapsed time, version, results and any exceptions. For a real incident, confirm application-specific data freshness before considering cutover.

## 5. Shut down and detach

After recording results, verify the container and device identities. The commands below discard the test writes. If variables were lost, reconstruct them from your drill record, `lsblk`, `sudo docker ps -a --no-trunc`, `sudo dmsetup table`, `findmnt` and `sudo losetup -a`. Check each mapping before cleanup. Never force a detach.

```bash
test "$(cat /sys/devices/virtual/dmi/id/board_asset_tag)" = "$instance"
test "$(lsblk -dnro SERIAL "$dev")" = "${restore/-/}"
test "$(sudo blockdev --getro "$dev")" = 1
test "$(sudo docker inspect -f '{{.Id}}' "$name")" = "$cid"
sudo docker stop --time 120 "$cid"
test "$(sudo docker inspect -f '{{.State.ExitCode}}' "$cid")" = 0
test "$(sudo findmnt -n -o SOURCE --target "$mnt")" = "/dev/mapper/$map"
test "$(sudo losetup -j "$work/writes" | cut -d : -f1)" = "$loop"
test "$(sudo dmsetup table "$map")" = \
  "0 $(sudo blockdev --getsz "$dev") snapshot $(lsblk -dnro MAJ:MIN "$dev") $(lsblk -dnro MAJ:MIN "$loop") N 16"
sudo docker rm "$cid"
sudo umount "$mnt"
sudo dmsetup remove "$map"
sudo losetup -d "$loop"
sudo udevadm settle
test -z "$(sudo losetup -j "$work/writes")"
sudo unlink "$work/writes"
sudo rmdir "$mnt" "$work"
lsblk -o NAME,SERIAL,RO,MOUNTPOINTS "$dev"
awk '{print "EBS writes", $5, "sectors written", $7, "discards", $12}' \
  "/sys/block/$(basename "$dev")/stat"
```

Confirm zero writes, sectors written and discards, and no remaining mounts or dependent devices. In EC2 detach **only the recorded restore volume** from the test host. Verify `available` with no attachments and confirm the source recovery point still exists. Review ongoing costs for the test instance, disk and public IP. Arrange authorized retirement of temporary resources after the test.

## Drill record

On 2026-12-30 a manual encrypted EBS snapshot recovered with MongoDB 5.0.32 and Docker Engine 25.0.18. The isolated member became primary. Reads found 334 nonempty and 80 empty application collections. Both validations and the GridFS sample passed. MongoDB exited cleanly and the restored disk recorded zero writes. Future counts will vary.

Repeat every six months and after major storage or MongoDB changes. Use a scheduled recovery point for the next drill.

See [MongoDB filesystem snapshots](https://www.mongodb.com/docs/manual/core/backups/), [AWS Backup events](https://docs.aws.amazon.com/aws-backup/latest/devguide/eventbridge.html), [AWS Backup metrics](https://docs.aws.amazon.com/aws-backup/latest/devguide/cloudwatch.html).
