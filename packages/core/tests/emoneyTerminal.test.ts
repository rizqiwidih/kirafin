import { describe, expect, it } from 'vitest';
import { normalizeTerminalId, terminalLabel } from '../src/parsers/emoneyTerminal';

describe('e-money terminals', () => {
  it('normalizes padded terminal ids', () => {
    expect(normalizeTerminalId(' 00012345 ')).toBe('12345');
    expect(terminalLabel('12345', { '12345': 'Kopi Senja' })).toBe('Kopi Senja');
    expect(terminalLabel('99999', {})).toBe('Terminal 99999');
  });
});
