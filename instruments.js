const future = (name, multiplier, seed, end, prev, scale) => ({
  name,
  multiplier,
  exchange: "CME",
  tick: 0.25,
  seed,
  end,
  prev,
  scale,
  index: false,
});
const index = (name, seed, end, prev, scale) => ({
  name,
  exchange: "CBOE",
  tick: 0.01,
  seed,
  end,
  prev,
  scale,
  index: true,
});
export const specs = {
  NQ: future("E-mini 纳斯达克 100", 20, 472, 21864.5, 21702, 1),
  ES: future("E-mini 标普 500", 50, 281, 6032.25, 6052, 0.31),
  MNQ: future("微型纳斯达克 100", 2, 472, 21864.25, 21701.75, 1),
  MES: future("微型标普 500", 5, 281, 6032, 6051.75, 0.31),
  SPX: index("标普 500 指数", 281, 6024.19, 6044.32, 0.31),
  VIX: index("波动率指数", 923, 17.82, 17.19, 0.006),
};
export const symbols = Object.keys(specs);
export function contract(symbol, month) {
  const { index, exchange, multiplier } = specs[symbol];
  const base = { symbol, exchange, currency: "USD" };
  if (index) return { ...base, secType: "IND" };
  return {
    ...base,
    multiplier: String(multiplier),
    ...(month
      ? { secType: "FUT", lastTradeDateOrContractMonth: month }
      : { secType: "CONTFUT" }),
  };
}
