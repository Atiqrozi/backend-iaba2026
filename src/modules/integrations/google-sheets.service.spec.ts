import { normalizeSheetRange } from './google-sheets.service';

describe('normalizeSheetRange', () => {
  it('uses the configured worksheet for a column-only range', () => {
    expect(normalizeSheetRange('A:K', 'Sheet 1')).toBe("'Sheet 1'!A:K");
  });

  it('quotes an unquoted worksheet name that contains spaces', () => {
    expect(normalizeSheetRange('Sheet 1!A:K', 'Other')).toBe("'Sheet 1'!A:K");
  });

  it('preserves a quoted worksheet name and escapes apostrophes', () => {
    expect(normalizeSheetRange("'People''s Sheet'!A:K", 'Other')).toBe("'People''s Sheet'!A:K");
  });
});
