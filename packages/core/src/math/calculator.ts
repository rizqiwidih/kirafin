import { assertSafeMinorAmount, divideHalfUp } from './rounding';

type CalcOp = '+' | '-' | '*' | '/';

// Evaluates simple left-to-right / standard precedence keypad expressions without eval().
export function evaluateCalculatorExpression(expression: string): number {
  const normalized = expression.replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');

  if (!normalized) {
    return 0;
  }

  if (!/^[0-9+\-*/]+$/.test(normalized)) {
    throw new Error(`Unsupported calculator expression: "${expression}"`);
  }

  const tokens = normalized.match(/(\d+|[+\-*/])/g) ?? [];

  // First pass: resolve * and /.
  const values: number[] = [];
  const ops: CalcOp[] = [];
  let idx = 0;

  // Support optional leading unary minus.
  let firstSign = 1;
  if (tokens[0] === '-') {
    firstSign = -1;
    idx = 1;
  } else if (tokens[0] === '+') {
    idx = 1;
  }

  const firstToken = tokens[idx];
  if (!firstToken || !/^\d+$/.test(firstToken)) {
    throw new Error(`Expression must start with a number: "${expression}"`);
  }
  values.push(firstSign * assertSafeMinorAmount(Number.parseInt(firstToken, 10), 'operand'));
  idx += 1;

  while (idx < tokens.length) {
    const opToken = tokens[idx];
    const numToken = tokens[idx + 1];
    if (!opToken || !numToken || !/^[+\-*/]$/.test(opToken) || !/^\d+$/.test(numToken)) {
      throw new Error(`Malformed calculator expression: "${expression}"`);
    }

    const rhs = assertSafeMinorAmount(Number.parseInt(numToken, 10), 'operand');
    const op = opToken as CalcOp;

    if (op === '*' || op === '/') {
      const lhs = values.pop() ?? 0;
      const computed =
        op === '*' ? assertSafeMinorAmount(lhs * rhs, 'product') : divideHalfUp(lhs, rhs);
      values.push(computed);
    } else {
      ops.push(op);
      values.push(rhs);
    }
    idx += 2;
  }

  let acc = values[0] ?? 0;
  for (let i = 0; i < ops.length; i += 1) {
    const rhs = values[i + 1] ?? 0;
    acc = ops[i] === '+' ? acc + rhs : acc - rhs;
  }

  return assertSafeMinorAmount(acc, 'calculatorResult');
}
