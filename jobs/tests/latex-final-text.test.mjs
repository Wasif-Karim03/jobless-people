import{test}from'node:test';import assert from'node:assert/strict';
import{latexVisibleText}from'../lib/cv/latex-visible.mjs';import{comparePdfText}from'../lib/cv/document-validation.mjs';
const source=String.raw`\documentclass[10pt]{article}
\usepackage{geometry}\definecolor{Navy}{HTML}{213D68}
\newcommand{\resumeItem}[1]{\item #1}
\begin{document}
{\color{Navy}\fontsize{18}{20}\selectfont Fictional Example}
\href{https://example.test/9000}{\underline{portfolio}}
\section{Experience}
\resumeItem{Built a 500-example benchmark and a 50-example suite; tested 20\% of fixtures.}
\renewcommand{\textbf}[1]{#1}
\begin{itemize}[leftmargin=16pt]\item Verified output.\end{itemize}
\end{document}`;
const visible='Fictional Example portfolio Experience Built a 500-example benchmark and a 50-example suite; tested 20% of fixtures. Verified output.';
test('LaTeX final text ignores formatting, macro definitions and link destinations while preserving visible claims',()=>{
 const t=latexVisibleText(source);for(const bad of ['9000','213D68','18','leftmargin','geometry'])assert.ok(!t.includes(bad));
 assert.match(t,/500-example/);assert.match(t,/50-example/);assert.match(t,/20%/);assert.equal(comparePdfText(source,visible).ok,true);
});
test('missing rendered candidate counts still block after layout metadata is excluded',()=>{
 const r=comparePdfText(source,visible.replace('500-example','example'));assert.equal(r.ok,false);assert.ok(r.missingNumbers.includes('500'));
});
test('nested text groups and escaped braces do not suppress neighboring candidate content',()=>{
 const text=latexVisibleText(String.raw`\begin{document}\textcolor{Navy}{\textbf{Built {nested} tools}} \resumeItem{Saved 42 hours and printed \{safe\}.} % hidden 999
\resumeItem{Retained 7 tests.}\end{document}`);
 assert.match(text,/nested/);assert.match(text,/42 hours/);assert.match(text,/7 tests/);assert.ok(!text.includes('999'));assert.ok(text.includes('{safe}'));
});

test('adjacent heading arguments retain word boundaries and line-break dimensions stay invisible',()=>{
 const src=String.raw`\begin{document}\resumeSubheading{Engineer}{Aug 2026}{Fixture}{City}\\[3pt]\resumeProjectHeading{Project}{2025}\end{document}`;
 const result=comparePdfText(src,'Engineer Aug 2026 Fixture City Project 2025');assert.equal(result.ok,true,JSON.stringify(result));
});
