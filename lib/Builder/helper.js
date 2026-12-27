const helper = {
  rand: (n) => Math.random().toString(36).slice(2, 2 + n),
  now: () => Date.now()
};
export { helper };
export default helper;
