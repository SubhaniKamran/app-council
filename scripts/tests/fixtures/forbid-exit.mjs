// Preloaded by the CLI tests: the CLI must let the process end by itself.
process.exit = () => { throw new Error('process.exit called'); };
