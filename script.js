/* ======================================
   NOVA PREMIUM SCIENTIFIC CALCULATOR
   Vanilla JavaScript - No eval()
   ====================================== */

const $ = (id) => document.getElementById(id);

const expressionDisplay = $("expression");
const resultDisplay = $("result");
const errorMessage = $("errorMessage");
const scientificPanel = $("scientificPanel");
const historyList = $("historyList");
const memoryIndicator = $("memoryIndicator");
const toast = $("toast");

let expression = "";
let currentResult = 0;
let memory = 0;
let isScientific = false;
let isDegree = true;
let justCalculated = false;

let history = loadStorage("novaHistory", []);
let savedTheme = loadStorage("novaTheme", "dark");

// Safe LocalStorage helper
function loadStorage(key, fallback) {
    try {
        const value = localStorage.getItem(key);
        return value === null ? fallback : JSON.parse(value);
    } catch {
        return fallback;
    }
}

function saveStorage(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        showToast("Storage unavailable");
    }
}

// ======================================
// SAFE MATHEMATICAL EXPRESSION PARSER
// ======================================

function tokenize(input) {
    const tokens = [];
    let i = 0;

    while (i < input.length) {
        const char = input[i];

        if (/\s/.test(char)) {
            i++;
            continue;
        }

        const numberMatch = input.slice(i).match(
            /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/
        );

        if (numberMatch) {
            tokens.push({
                type: "number",
                value: Number(numberMatch[0])
            });
            i += numberMatch[0].length;
            continue;
        }

        const identifier = input.slice(i).match(/^[a-zA-Z]+/);

        if (identifier) {
            tokens.push({
                type: "identifier",
                value: identifier[0].toLowerCase()
            });
            i += identifier[0].length;
            continue;
        }

        if ("+-*/^!()".includes(char)) {
            tokens.push({
                type: "operator",
                value: char
            });
            i++;
            continue;
        }

        throw new Error("Invalid character");
    }

    tokens.push({ type: "eof", value: "" });
    return tokens;
}

function parseExpression(input) {
    const tokens = tokenize(input);
    let position = 0;

    function peek() {
        return tokens[position];
    }

    function consume(value) {
        if (peek().value === value) {
            position++;
            return true;
        }
        return false;
    }

    function requireFinite(value) {
        if (!Number.isFinite(value)) {
            throw new Error("Result is outside the valid range");
        }
        return value;
    }

    // Addition and subtraction
    function parseAddSub() {
        let value = parseMulDiv();

        while (peek().value === "+" || peek().value === "-") {
            const op = tokens[position++].value;
            const right = parseMulDiv();

            value = op === "+"
                ? value + right
                : value - right;

            requireFinite(value);
        }

        return value;
    }

    // Multiplication and division
    function parseMulDiv() {
        let value = parseUnary();

        while (["*", "/"].includes(peek().value)) {
            const op = tokens[position++].value;
            const right = parseUnary();

            if (op === "/" && right === 0) {
                throw new Error("Cannot divide by zero");
            }

            value = op === "*"
                ? value * right
                : value / right;

            requireFinite(value);
        }

        return value;
    }

    // Unary positive and negative
    function parseUnary() {
        if (consume("+")) return parseUnary();
        if (consume("-")) return -parseUnary();

        return parsePower();
    }

    // Power is right-associative
    function parsePower() {
        let value = parsePostfix();

        if (consume("^")) {
            const exponent = parseUnary();
            value = Math.pow(value, exponent);
            requireFinite(value);
        }

        return value;
    }

    // Factorial
    function parsePostfix() {
        let value = parsePrimary();

        while (consume("!")) {
            if (!Number.isInteger(value) || value < 0 || value > 170) {
                throw new Error("Factorial requires an integer from 0 to 170");
            }

            let factorial = 1;

            for (let i = 2; i <= value; i++) {
                factorial *= i;
            }

            value = factorial;
        }

        return value;
    }

    // Numbers, constants, functions and parentheses
    function parsePrimary() {
        const token = peek();

        if (token.type === "number") {
            position++;
            return token.value;
        }

        if (consume("(")) {
            const value = parseAddSub();

            if (!consume(")")) {
                throw new Error("Missing closing parenthesis");
            }

            return value;
        }

        if (token.type === "identifier") {
            position++;

            const name = token.value;

            if (name === "pi") return Math.PI;
            if (name === "e") return Math.E;

            const allowedFunctions = [
                "sin", "cos", "tan",
                "sqrt", "log", "ln"
            ];

            if (!allowedFunctions.includes(name)) {
                throw new Error("Unknown function");
            }

            if (!consume("(")) {
                throw new Error("Function needs parentheses");
            }

            const argument = parseAddSub();

            if (!consume(")")) {
                throw new Error("Missing function parenthesis");
            }

            let value;

            switch (name) {
                case "sin":
                    value = Math.sin(
                        isDegree ? argument * Math.PI / 180 : argument
                    );
                    break;

                case "cos":
                    value = Math.cos(
                        isDegree ? argument * Math.PI / 180 : argument
                    );
                    break;

                case "tan": {
                    const angle = isDegree
                        ? argument * Math.PI / 180
                        : argument;

                    if (Math.abs(Math.cos(angle)) < 1e-12) {
                        throw new Error("Tangent is undefined here");
                    }

                    value = Math.tan(angle);
                    break;
                }

                case "sqrt":
                    if (argument < 0) {
                        throw new Error("Square root of a negative number");
                    }
                    value = Math.sqrt(argument);
                    break;

                case "log":
                    if (argument <= 0) {
                        throw new Error("Logarithm requires a positive number");
                    }
                    value = Math.log10(argument);
                    break;

                case "ln":
                    if (argument <= 0) {
                        throw new Error("Natural log requires a positive number");
                    }
                    value = Math.log(argument);
                    break;
            }

            return requireFinite(value);
        }

        throw new Error("Invalid expression");
    }

    const result = parseAddSub();

    if (peek().type !== "eof") {
        throw new Error("Invalid mathematical expression");
    }

    return requireFinite(result);
}

// ======================================
// NUMBER FORMATTING
// ======================================

function formatNumber(number) {
    if (!Number.isFinite(number)) {
        return "Error";
    }

    if (Object.is(number, -0)) {
        number = 0;
    }

    const rounded = Number(number.toPrecision(12));

    if (Math.abs(rounded) >= 1e12 ||
        (Math.abs(rounded) > 0 && Math.abs(rounded) < 1e-8)) {
        return rounded.toExponential(7);
    }

    return String(rounded);
}

// ======================================
// DISPLAY AND LIVE PREVIEW
// ======================================

function updateDisplay() {
    expressionDisplay.textContent = expression || "0";
    errorMessage.textContent = "";

    if (!expression) {
        resultDisplay.textContent = "0";
        currentResult = 0;
        return;
    }

    try {
        const result = parseExpression(expression);

        currentResult = result;
        resultDisplay.textContent = formatNumber(result);

    } catch {
        resultDisplay.textContent = "—";
    }
}

function showError(message) {
    errorMessage.textContent = message;
    resultDisplay.textContent = "Error";
}

// ======================================
// INPUT FUNCTIONS
// ======================================

function addInput(value) {
    if (justCalculated) {
        if (/^[0-9.]$/.test(value)) {
            expression = "";
        }
        justCalculated = false;
    }

    if (value === ".") {
        const lastNumber = expression.split(/[+\-*/^()]/).pop();

        if (lastNumber.includes(".")) return;

        if (!lastNumber) value = "0.";
    }

    expression += value;
    updateDisplay();
}

function addOperator(operator) {
    if (!expression) {
        if (operator === "-") {
            addInput("-");
        }
        return;
    }

    justCalculated = false;

    if (/[+\-*/^]$/.test(expression)) {
        if (operator === "-" && !expression.endsWith("-")) {
            expression += operator;
        } else {
            expression = expression.slice(0, -1) + operator;
        }
    } else {
        expression += operator;
    }

    updateDisplay();
}

function clearCalculator() {
    expression = "";
    currentResult = 0;
    justCalculated = false;
    updateDisplay();
}

function deleteLast() {
    expression = expression.slice(0, -1);
    justCalculated = false;
    updateDisplay();
}

function toggleSign() {
    if (!expression) {
        expression = "-";
    } else {
        expression = `(-1*(${expression}))`;
    }

    justCalculated = false;
    updateDisplay();
}

function addPercent() {
    if (!expression) return;

    expression += "/100";
    justCalculated = false;
    updateDisplay();
}

function addSquare() {
    if (!expression) return;
    expression = `(${expression})^2`;
    justCalculated = false;
    updateDisplay();
}

function addCube() {
    if (!expression) return;
    expression = `(${expression})^3`;
    justCalculated = false;
    updateDisplay();
}

function addFactorial() {
    if (!expression) return;

    expression = `(${expression})!`;
    justCalculated = false;
    updateDisplay();
}

// ======================================
// CALCULATION
// ======================================

function calculate() {
    if (!expression) return;

    try {
        const originalExpression = expression;
        const result = parseExpression(expression);

        currentResult = result;

        resultDisplay.textContent = formatNumber(result);
        errorMessage.textContent = "";

        history.unshift({
            expression: originalExpression,
            result: formatNumber(result)
        });

        history = history.slice(0, 30);

        saveStorage("novaHistory", history);
        renderHistory();

        expression = formatNumber(result);
        justCalculated = true;

        expressionDisplay.textContent = originalExpression;
        resultDisplay.textContent = formatNumber(result);

    } catch (error) {
        showError