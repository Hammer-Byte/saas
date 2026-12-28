export const color = {
    dim: (text) => `\x1b[2m${text}\x1b[0m`,
    green: (text) => `\x1b[32m${text}\x1b[0m`,
    red: (text) => `\x1b[31m${text}\x1b[0m`,
    yellow: (text) => `\x1b[33m${text}\x1b[0m`,
    bold: (text) => `\x1b[1m${text}\x1b[0m`,
};

export const log = (message) => console.log(`${color.dim(new Date().toLocaleTimeString("en-GB"))} ${message}`);

/** First line only: browser and network errors carry long call stacks. */
export const shortError = (error) => String(error?.message || error).split("\n")[0];
