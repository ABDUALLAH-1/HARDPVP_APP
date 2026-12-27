/** What a date box wants to read, in the time of this computer. */
export const inputTime = (at: number): string => new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
