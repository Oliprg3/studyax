import type { LiveFormula, SceneGraph } from '../types/study';

type TokenType =
  | 'number'
  | 'string'
  | 'ident'
  | 'op'
  | 'paren'
  | 'comma'
  | 'question'
  | 'colon'
  | 'eof';

interface Token {
  type: TokenType;
  value: string;
}

const MULTI_CHAR_OPS = ['===', '!==', '<=', '>=', '==', '!=', '&&', '||', '**'];
const SINGLE_CHAR_OPS = new Set(['+', '-', '*', '/', '%', '^', '<', '>', '!']);

export function tokenizeExpression(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (ch === "'" || ch === '"') {
      const quote = ch;
      i += 1;
      let str = '';
      while (i < input.length && input[i] !== quote) {
        if (input[i] === '\\' && i + 1 < input.length) {
          i += 1;
          str += input[i];
        } else {
          str += input[i];
        }
        i += 1;
      }
      if (i >= input.length) {
        throw new Error('Unterminated string literal');
      }
      i += 1;
      tokens.push({ type: 'string', value: str });
      continue;
    }

    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input[i + 1] ?? ''))) {
      let numStr = '';
      let hasDot = false;
      while (i < input.length) {
        const c = input[i];
        if (/[0-9]/.test(c)) {
          numStr += c;
          i += 1;
        } else if (c === '.' && !hasDot) {
          hasDot = true;
          numStr += c;
          i += 1;
        } else {
          break;
        }
      }
      if ((input[i] === 'e' || input[i] === 'E') && /[0-9+-]/.test(input[i + 1] ?? '')) {
        numStr += input[i];
        i += 1;
        if (input[i] === '+' || input[i] === '-') {
          numStr += input[i];
          i += 1;
        }
        while (i < input.length && /[0-9]/.test(input[i])) {
          numStr += input[i];
          i += 1;
        }
      }
      tokens.push({ type: 'number', value: numStr });
      continue;
    }

    if (/[a-zA-Z_$]/.test(ch)) {
      let ident = '';
      while (i < input.length && /[a-zA-Z0-9_$.]/.test(input[i])) {
        ident += input[i];
        i += 1;
      }
      tokens.push({ type: 'ident', value: ident });
      continue;
    }

    const matchedMulti = MULTI_CHAR_OPS.find((op) => input.startsWith(op, i));
    if (matchedMulti) {
      tokens.push({ type: 'op', value: matchedMulti });
      i += matchedMulti.length;
      continue;
    }

    if (SINGLE_CHAR_OPS.has(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i += 1;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'comma', value: ch });
      i += 1;
      continue;
    }

    if (ch === '?') {
      tokens.push({ type: 'question', value: ch });
      i += 1;
      continue;
    }

    if (ch === ':') {
      tokens.push({ type: 'colon', value: ch });
      i += 1;
      continue;
    }

    throw new Error(`Unexpected character "${ch}" in expression`);
  }

  tokens.push({ type: 'eof', value: '' });
  return tokens;
}

type EvalValue = number | string | boolean;

const SAFE_FUNCTIONS: Record<string, (...args: number[]) => number> = {
  'Math.floor': Math.floor,
  floor: Math.floor,
  'Math.ceil': Math.ceil,
  ceil: Math.ceil,
  'Math.round': Math.round,
  round: Math.round,
  'Math.trunc': Math.trunc,
  trunc: Math.trunc,
  'Math.abs': Math.abs,
  abs: Math.abs,
  'Math.min': Math.min,
  min: Math.min,
  'Math.max': Math.max,
  max: Math.max,
  'Math.sqrt': Math.sqrt,
  sqrt: Math.sqrt,
  'Math.pow': Math.pow,
  pow: Math.pow,
  'Math.sin': Math.sin,
  sin: Math.sin,
  'Math.cos': Math.cos,
  cos: Math.cos,
  'Math.tan': Math.tan,
  tan: Math.tan,
  'Math.atan2': Math.atan2,
  atan2: Math.atan2,
  'Math.exp': Math.exp,
  exp: Math.exp,
  'Math.log': Math.log,
  log: Math.log,
  'Math.log10': Math.log10,
  log10: Math.log10,
  'Math.sign': Math.sign,
  sign: Math.sign,
  'Math.hypot': Math.hypot,
  hypot: Math.hypot,
  clamp: (val: number, lo: number, hi: number) => Math.min(Math.max(val, lo), hi),
};

const SAFE_CONSTANTS: Record<string, EvalValue> = {
  'Math.PI': Math.PI,
  PI: Math.PI,
  'Math.E': Math.E,
  E: Math.E,
  true: true,
  false: false,
};

class ExpressionParser {
  private pos = 0;
  private tokens: Token[];
  private scope: Record<string, number>;

  constructor(tokens: Token[], scope: Record<string, number>) {
    this.tokens = tokens;
    this.scope = scope;
  }

  private peek(): Token {
    return this.tokens[this.pos] ?? { type: 'eof', value: '' };
  }

  private consume(): Token {
    const tok = this.peek();
    this.pos += 1;
    return tok;
  }

  parse(): EvalValue {
    const val = this.parseTernary();
    if (this.peek().type !== 'eof') {
      throw new Error(`Unexpected token "${this.peek().value}"`);
    }
    return val;
  }

  private parseTernary(): EvalValue {
    const cond = this.parseOr();
    if (this.peek().type === 'question') {
      this.consume();
      const truthy = this.parseTernary();
      if (this.peek().type !== 'colon') {
        throw new Error('Expected ":" in ternary expression');
      }
      this.consume();
      const falsy = this.parseTernary();
      return cond ? truthy : falsy;
    }
    return cond;
  }

  private parseOr(): EvalValue {
    let left = this.parseAnd();
    while (this.peek().type === 'op' && this.peek().value === '||') {
      this.consume();
      const right = this.parseAnd();
      left = Boolean(left) || Boolean(right);
    }
    return left;
  }

  private parseAnd(): EvalValue {
    let left = this.parseEquality();
    while (this.peek().type === 'op' && this.peek().value === '&&') {
      this.consume();
      const right = this.parseEquality();
      left = Boolean(left) && Boolean(right);
    }
    return left;
  }

  private parseEquality(): EvalValue {
    let left = this.parseRelational();
    while (
      this.peek().type === 'op' &&
      ['==', '===', '!=', '!=='].includes(this.peek().value)
    ) {
      const op = this.consume().value;
      const right = this.parseRelational();
      if (op === '==' || op === '===') {
        left = left === right;
      } else {
        left = left !== right;
      }
    }
    return left;
  }

  private parseRelational(): EvalValue {
    let left = this.parseAdditive();
    while (
      this.peek().type === 'op' &&
      ['<', '<=', '>', '>='].includes(this.peek().value)
    ) {
      const op = this.consume().value;
      const right = this.parseAdditive();
      const lNum = Number(left);
      const rNum = Number(right);
      if (op === '<') left = lNum < rNum;
      else if (op === '<=') left = lNum <= rNum;
      else if (op === '>') left = lNum > rNum;
      else left = lNum >= rNum;
    }
    return left;
  }

  private parseAdditive(): EvalValue {
    let left = this.parseMultiplicative();
    while (
      this.peek().type === 'op' &&
      (this.peek().value === '+' || this.peek().value === '-')
    ) {
      const op = this.consume().value;
      const right = this.parseMultiplicative();
      if (op === '+' && (typeof left === 'string' || typeof right === 'string')) {
        left = String(left) + String(right);
      } else if (op === '+') {
        left = Number(left) + Number(right);
      } else {
        left = Number(left) - Number(right);
      }
    }
    return left;
  }

  private parseMultiplicative(): EvalValue {
    let left = this.parseExponent();
    while (
      this.peek().type === 'op' &&
      ['*', '/', '%'].includes(this.peek().value)
    ) {
      const op = this.consume().value;
      const right = this.parseExponent();
      const l = Number(left);
      const r = Number(right);
      if (op === '*') left = l * r;
      else if (op === '/') left = r === 0 ? 0 : l / r;
      else left = r === 0 ? 0 : l % r;
    }
    return left;
  }

  private parseExponent(): EvalValue {
    const base = this.parseUnary();
    if (
      this.peek().type === 'op' &&
      (this.peek().value === '**' || this.peek().value === '^')
    ) {
      this.consume();
      const exp = this.parseExponent();
      return Math.pow(Number(base), Number(exp));
    }
    return base;
  }

  private parseUnary(): EvalValue {
    if (this.peek().type === 'op') {
      const op = this.peek().value;
      if (op === '-') {
        this.consume();
        return -Number(this.parseUnary());
      }
      if (op === '+') {
        this.consume();
        return Number(this.parseUnary());
      }
      if (op === '!') {
        this.consume();
        return !this.parseUnary();
      }
    }
    return this.parsePrimary();
  }

  private parsePrimary(): EvalValue {
    const tok = this.peek();

    if (tok.type === 'number') {
      this.consume();
      return Number(tok.value);
    }

    if (tok.type === 'string') {
      this.consume();
      return tok.value;
    }

    if (tok.type === 'paren' && tok.value === '(') {
      this.consume();
      const expr = this.parseTernary();
      if (this.peek().type !== 'paren' || this.peek().value !== ')') {
        throw new Error('Expected ")"');
      }
      this.consume();
      return expr;
    }

    if (tok.type === 'ident') {
      this.consume();
      const name = tok.value;

      if (this.peek().type === 'paren' && this.peek().value === '(') {
        this.consume();
        const args: number[] = [];
        if (!(this.peek().type === 'paren' && this.peek().value === ')')) {
          args.push(Number(this.parseTernary()));
          while (this.peek().type === 'comma') {
            this.consume();
            args.push(Number(this.parseTernary()));
          }
        }
        if (this.peek().type !== 'paren' || this.peek().value !== ')') {
          throw new Error(`Expected ")" after arguments to ${name}`);
        }
        this.consume();

        const fn = SAFE_FUNCTIONS[name];
        if (!fn) {
          throw new Error(`Disallowed function "${name}"`);
        }
        const out = fn(...args);
        return Number.isFinite(out) ? out : 0;
      }

      if (Object.prototype.hasOwnProperty.call(SAFE_CONSTANTS, name)) {
        return SAFE_CONSTANTS[name];
      }
      if (Object.prototype.hasOwnProperty.call(this.scope, name)) {
        const v = this.scope[name];
        return Number.isFinite(v) ? v : 0;
      }
      return 0;
    }

    throw new Error(`Unexpected token "${tok.value || tok.type}"`);
  }
}

export function evaluateExpression(
  expression: string | undefined,
  scope: Record<string, number>,
  fallback: EvalValue = 0
): EvalValue {
  if (!expression || !expression.trim()) {
    return fallback;
  }
  try {
    const tokens = tokenizeExpression(expression);
    const parser = new ExpressionParser(tokens, scope);
    const result = parser.parse();
    if (typeof result === 'number' && !Number.isFinite(result)) {
      return fallback;
    }
    return result;
  } catch {
    return fallback;
  }
}

export function evaluateNumericExpression(
  expression: string | undefined,
  scope: Record<string, number>,
  fallback = 0
): number {
  const val = evaluateExpression(expression, scope, fallback);
  const num = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(num) ? num : fallback;
}

export function evaluateBooleanExpression(
  expression: string | undefined,
  scope: Record<string, number>,
  fallback = false
): boolean {
  if (!expression || !expression.trim()) return fallback;
  return Boolean(evaluateExpression(expression, scope, fallback));
}

export function formatTelemetryValue(val: EvalValue): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'boolean') return val ? 'True' : 'False';
  if (!Number.isFinite(val)) return '0';
  if (Number.isInteger(val)) return String(val);
  return val.toFixed(2).replace(/\.?0+$/, '');
}

export interface EvaluatedTelemetryItem {
  id: string;
  label: string;
  value: string;
  unit?: string;
  status: 'target' | 'trap' | 'neutral';
}

export function computeLiveTelemetry(
  sceneGraph: SceneGraph,
  sliderValues: Record<string, number>
): EvaluatedTelemetryItem[] {
  return (sceneGraph.liveFormulas ?? []).map((formula: LiveFormula) => {
    const raw = evaluateExpression(formula.expression, sliderValues, 0);
    const rawStatus = formula.statusExpression
      ? String(evaluateExpression(formula.statusExpression, sliderValues, 'neutral'))
      : 'neutral';
    const status: 'target' | 'trap' | 'neutral' =
      rawStatus === 'target' || rawStatus === 'trap' ? rawStatus : 'neutral';

    return {
      id: formula.id,
      label: formula.label,
      value: formatTelemetryValue(raw),
      unit: formula.unit,
      status,
    };
  });
}
