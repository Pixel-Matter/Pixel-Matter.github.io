// The script of the pack's page, in every language. The page sets `specimens`, each language's text for a screen.
const language = document.getElementById("language");
function show(code) {
    if (!specimens[code]) return;
    language.value = code;
    for (const text of document.querySelectorAll(".text")) {
        text.textContent = specimens[code];
        text.lang = code;
    }
}
for (const figure of document.querySelectorAll("figure")) {
    const text = figure.querySelector(".text");
    figure.querySelector(".reset").onclick = () => text.textContent = specimens[language.value];
    for (const [face, property] of [["bold", "fontWeight"], ["italic", "fontStyle"]]) {
        const button = figure.querySelector("." + face);
        if (button) button.onclick = () => {
            button.ariaPressed = !text.style[property];
            text.style[property] = text.style[property] ? "" : face;
        };
    }
}
// The languages' samples are in any of the fonts: a button for each, and Bold and Italic for a font that has them.
// The font is kept for the next visit.
const samples = document.querySelector("#languages dl"), sampleKeys = document.querySelector("#languages .keys");
const sampleFaces = [["bold", "fontWeight"], ["italic", "fontStyle"]].map(([face, property]) => {
    const button = document.createElement("button");
    button.textContent = sampleKeys.dataset[face];
    button.onclick = () => {
        samples.style[property] = samples.style[property] ? "" : face;
        sample(samples.dataset.font);
    };
    return { face, property, button };
});
function sample(id) {
    const font = document.getElementById(id);
    samples.dataset.font = localStorage.polyglotSample = id;
    samples.style.fontFamily = font.style.fontFamily;
    for (const { face, property, button } of sampleFaces) {
        button.hidden = !font.querySelector("." + face);
        if (button.hidden) samples.style[property] = "";
        button.ariaPressed = !!samples.style[property];
    }
    for (const button of sampleKeys.querySelectorAll("[value]")) button.ariaPressed = button.value === id;
}
for (const font of document.querySelectorAll("section.font")) {
    const button = document.createElement("button");
    button.textContent = document.querySelector(`nav a[href="#${font.id}"]`).textContent;
    button.value = font.id;
    button.style.fontFamily = font.style.fontFamily;
    button.onclick = () => sample(font.id);
    sampleKeys.append(button);
}
sampleKeys.append(...sampleFaces.map((face) => face.button));
sample(document.getElementById(localStorage.polyglotSample) ? localStorage.polyglotSample : "zx-spectrum-6x8");
// The mark's letters load anew when the page opens and every ten seconds after, one tile after another from the
// left: each in another machine's font, no two neighbours in the same, in the bold or the regular of a font with
// both, and as one of the letters that can stand for its letter of the name.
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
function loadMark() {
    let last;
    document.querySelectorAll(".mark span").forEach((letter, place) => {
        const fonts = [...document.querySelectorAll("section.font")].filter((font) => font !== last);
        const font = last = fonts[Math.floor(Math.random() * fonts.length)];
        const letters = letter.dataset.letters;
        const show = () => {
            letter.textContent = letters[Math.floor(Math.random() * letters.length)];
            letter.className = font.id;
            letter.style.fontFamily = font.style.fontFamily;
            letter.style.fontWeight = font.querySelector(".bold") && Math.random() < 0.5 ? "bold" : "";
        };
        if (still) return show();
        // The stripes are the next machine's.
        setTimeout(() => letter.className = font.id + " loading", place * 100);
        setTimeout(show, place * 100 + 500);
    });
}
loadMark();
if (!still) setInterval(loadMark, 10000);
// A screen's caret: a cell of the text's grid over the character the next key goes before.
const caret = document.createElement("span");
caret.className = "caret";
// The box of the character at an index of a text's characters, which typing splits into several nodes.
function characterBox(text, index) {
    const nodes = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
    for (let node = nodes.nextNode(); node; index -= node.length, node = nodes.nextNode()) {
        if (index >= node.length) continue;
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        return range.getClientRects()[0];
    }
}
function placeCaret() {
    const selection = getSelection();
    const node = selection.focusNode;
    const text = node && (node.nodeType === 1 ? node : node.parentElement).closest(".text");
    if (!text || !selection.isCollapsed || document.activeElement !== text) return caret.remove();
    const before = document.createRange();
    before.setStart(text, 0);
    before.setEnd(node, selection.focusOffset);
    const all = text.textContent, index = before.toString().length;
    const glass = text.parentElement.getBoundingClientRect(), area = text.getBoundingClientRect();
    const height = parseFloat(getComputedStyle(text).fontSize);
    const width = height * getComputedStyle(text).getPropertyValue("--cw") / 8;
    const cell = (at) => {
        const box = characterBox(text, at);
        return [Math.round((box.left - area.left) / width), Math.round((box.top - area.top) / height)];
    };
    const ends = (at) => at >= all.length || all[at] === "\n";
    // A line's end has no box of its own: the caret is after the character before it, or on an empty line as many
    // rows under the last character above as there are line ends between them.
    let column = 0, row = index;
    if (!ends(index)) [column, row] = cell(index);
    else if (index && !ends(index - 1)) [column, row] = cell(index - 1), column++;
    else {
        let last = index - 1;
        while (last >= 0 && all[last] === "\n") last--;
        if (last >= 0) row = cell(last)[1] + index - 1 - last;
    }
    caret.textContent = ends(index) ? " " : all[index];
    caret.style.left = area.left - glass.left + column * width + "px";
    caret.style.top = area.top - glass.top + row * height + "px";
    caret.style.fontWeight = text.style.fontWeight;
    caret.style.fontStyle = text.style.fontStyle;
    if (caret.parentElement !== text.parentElement) text.parentElement.append(caret);
    // The caret is lit after each move.
    caret.style.animation = "none";
    caret.offsetWidth;
    caret.style.animation = "";
}
document.addEventListener("selectionchange", placeCaret);
addEventListener("resize", placeCaret);
for (const text of document.querySelectorAll(".text")) {
    text.addEventListener("input", placeCaret);
    text.addEventListener("blur", () => caret.remove());
    text.addEventListener("focus", placeCaret);
}
language.onchange = () => {
    show(language.value);
    history.replaceState(null, "", "?lang=" + language.value + location.hash);
};
show(new URLSearchParams(location.search).get("lang"));
const sizes = document.querySelectorAll(".size button");
language.value = document.querySelector(".text").lang;
function resize(size) {
    document.documentElement.style.setProperty("--px", size);
    for (const button of sizes) button.ariaPressed = button.textContent === size;
}
for (const button of sizes) {
    button.onclick = () => {
        resize(button.textContent);
        localStorage.polyglotSize = button.textContent;
    };
}
// The size the reader chose last, or the smallest on a phone.
const size = localStorage.polyglotSize || (innerWidth < 640 ? "1" : "2");
resize([...sizes].some((button) => button.textContent === size) ? size : "2");
