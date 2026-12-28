import markdownIt from "markdown-it";
import markdownItLatex from "markdown-it-latex";
import markdownItGithubAlerts from "markdown-it-github-alerts";
import hljs from "highlight.js/lib/core";
import javascript from "highlight.js/lib/languages/javascript";
import python from "highlight.js/lib/languages/python";
import "markdown-it-latex/dist/index.css";
import "../tactic_css/markdown_callouts.scss";
import {enableMarkdownCheckboxes} from "./markdown_checkbox";

hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("python", python);

export function createMarkdownRenderer({interactiveCheckboxes = false, highlightCode = true} = {}) {
    const md = markdownIt({html: true, linkify: true});
    if (highlightCode) {
        md.options.highlight = (source, language) => {
            if (language && hljs.getLanguage(language)) {
                try {
                    const result = hljs.highlight(source, {language, ignoreIllegals: true});
                    return '<pre><code class="hljs">' + result.value + '</code></pre>';
                } catch (error) {
                    // Fall back to escaped, unhighlighted code below.
                }
            }
            return '<pre><code class="hljs">' + md.utils.escapeHtml(source) + '</code></pre>';
        };
    }
    enableMarkdownCheckboxes(md, {interactive: interactiveCheckboxes});
    md.use(markdownItLatex);
    md.use(markdownItGithubAlerts);
    return md;
}
