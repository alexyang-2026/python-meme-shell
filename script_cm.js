import { EditorView, basicSetup } from "https://esm.sh/codemirror";
import { python } from "https://esm.sh/@codemirror/lang-python";
import { keymap } from "https://esm.sh/@codemirror/view";
import { Prec } from "https://esm.sh/@codemirror/state"; 
import { indentWithTab } from "https://esm.sh/@codemirror/commands";

import { syntaxHighlighting } from "https://esm.sh/@codemirror/language";
import { classHighlighter } from "https://esm.sh/@lezer/highlight";

/*
// console.log("CodeMirror imported")

const testEditor = new EditorView({
    doc: 'print("Hello")',
    extensions: [
        basicSetup,
        python()
    ],
    parent: document.querySelector("#cm-test")
})
*/

let pyodide;

async function initializePython() {
    pyodide = await loadPyodide(); // download the Python interpreter and wait

    // Before we add this, the code will return print("Hello World") as none and only log "Hello World" into the console
    // We must change the standard output
    pyodide.setStdout({
        batched: (text) => { // this is an anonymous function, just like saying function(text) { addOutput(text); }
            addOutput(text);
        }
        // batched means "wait until pyodide has a whole line", then call the anonymous function to add output

        //pyodide.setStdout() redirects Python's standard output (e.g. things produced by print()) to somewhere else.
        // Through "batched:", we tell Pyodide that whenever it has a complete line of text, it should call our function with that line of text.
        // In this case, that is the anonymous function containing addOutput().
        // The way that Pyodide knows when there is a new line of text is when we press enter (so it will detect \n).
    });
}

initializePython();

// Create a prompt dynamically
let indentLevel = 0;

const consoleDiv = document.querySelector("#console");

function createPrompt(promptText=">>>", initialText = "") {
    const inputLine = document.createElement("div");
    inputLine.classList.add("inputLine"); // just like <div class="inputLine">

    // The "prompt line" is the >>>
    const prompt = document.createElement("span");
    prompt.classList.add("prompt");
    prompt.textContent = promptText; 

    const inputContainer = document.createElement("span");
    inputContainer.classList.add("shellInput");

    inputLine.appendChild(prompt);
    inputLine.appendChild(inputContainer);
    consoleDiv.appendChild(inputLine);

    
    // Create a CodeMirror editor inside the container inputContainer
    const editor = new EditorView( {

        // doc is the text that codeMirror starts with
        doc: initialText,

        // adds features
        extensions: [
            basicSetup,
            python(), // treats this document as python

            syntaxHighlighting(classHighlighter),

            // The precedence is high, meaning that our function will override the default keymap behaviour
            Prec.highest(
                keymap.of([
                    {
                        key: "Enter",
                        run: function(view) {
                            const code = view.state.doc.toString();

                            codeBuffer.push(code);

                            if (checkIfIncomplete(code)) {
                                indentLevel++;
                                createPrompt("...", "    ".repeat(indentLevel));
                                return true;
                            }

                            const fullCode = codeBuffer.join("\n");

                            if (code.trim() !== "" && indentLevel > 0) {
                                createPrompt("...", "    ".repeat(indentLevel));
                                return true;
                            }

                            const shouldCreatePrompt = runCommand(fullCode);

                            codeBuffer = [];
                            indentLevel = 0;

                            if (shouldCreatePrompt) {
                                createPrompt();
                            }
                            
                            return true;
                        }
                    },
                    indentWithTab
                ])
            ),
        ],

        parent: inputContainer
    });

    // consoleDiv.scrollTop tells us how far the top of the visible console has been scrolled down from the top of the content
    // consoleDiv.scrollHeight tells us the total height of all the content inside the console
    // We set the current scroll position (scrollTop) total content height (scrollHeight) to tell the browser to scroll to the bottom
    consoleDiv.scrollTop = consoleDiv.scrollHeight;

    editor.dispatch({
        selection: {
            anchor: editor.state.doc.length
        }
    });

    editor.focus();
    updateGreyLineHeight();

    return editor;
}

function moveCursorToEnd(element) {
    // Create a new Range object (which represents a text selection)
    const range = document.createRange();

    // Get the browser's current selection/cursor
    const selection = window.getSelection();
    
    // Make the range cover ALL the text inside the element.
    // selectNodeContents() selects the text content within the DOM Tree's node, and we're not using selectNode because we don't want to select the HTML element
    range.selectNodeContents(element);

    // Make the selected range collapse into a cursor (with range = 0) ==> so the selection [print(i)] --> print(i)| for example, where | is the cursor after print(i)
    // range.collapse(true) --> collapse to the start, range.collapse(false) collapses to the end
    range.collapse(false);

    // Clear the browser's current selection
    selection.removeAllRanges();

    // Replace it with the range we just created
    selection.addRange(range);
}

function updateGreyLineHeight(){
    consoleDiv.style.setProperty(
        "--console-content-height",
        consoleDiv.scrollHeight + "px"
        // gives the variable from CSS --console-content-height a value which CSS will interpret as height
    );
}

let currentInput = createPrompt();

// codeBuffer is like our "notebook" that stores multi-line code and then lets pyodide run it
let codeBuffer = [];
let currentPrompt = ">>>";


function checkIfIncomplete(code){
    return (
        code.trim().endsWith(":") ||
        code.includes("(") && !code.includes(")") ||
        code.includes("[") && !code.includes("]") ||
        code.includes("{") && !code.includes("}")
    );
}

// function that outputs one line into the console
function addOutput(text, color="blue") {
    // Create a new <p> element
    const line = document.createElement("p");
    line.textContent = text;
    line.style.color = color;
    line.style.marginLeft = "32px";
    line.style.paddingLeft = "13px"; // this is different from the code input's padding-left: 13px because they are different HTML elements
    consoleDiv.appendChild(line);
    // remember consoleDiv is a query selector that represents <div id="console">...</div>, so it adds the line to that div
    updateGreyLineHeight();
}



function runCommand(code) {
    try {
        const result = pyodide.runPython(code);
        addOutput(result);
    } catch (error) {

        const memeRegex = /^([a-zA-Z0-9_]*)\((["'])print\2\)$/;
        const match = code.trim().match(memeRegex);

        if (match){
            const functionName = match[1];
            const output = functionName.replace(/([A-Z])/g, " $1").trim(); // Replace every capital EXCEPT the first one with a space + the capital letter captured by the regex
            addOutput(output);

            setTimeout(function () {
                addMemes();
                createPrompt(); // this is because I returned false after this, meaning that when I press enter to run HelloWorld("print") the shell won't auto-create a prompt
                consoleDiv.scrollTop = consoleDiv.scrollHeight;
            }, 1000);

            return false;
            
        } else {
            addOutput (error.message, "red");
            return true;
        }
    }
                                         
}


function addMemes() {
    const memeContainer = document.createElement("div");
    memeContainer.classList.add("memeContainer");

    const helloWorldMeme = document.createElement("img");
    const omgMeme = document.createElement("img");

    helloWorldMeme.src = "assets/printhelloworld.gif";
    omgMeme.src = "assets/omg_meme.png";

    helloWorldMeme.classList.add("meme");
    omgMeme.classList.add("meme");

    memeContainer.appendChild(helloWorldMeme);
    memeContainer.appendChild(omgMeme);

    consoleDiv.appendChild(memeContainer);
    
    consoleDiv.scrollTop = consoleDiv.scrollHeight;
}



