const socketHelper = {
  send: async (sock, target, payload, opts = {}) => {
    return await sock.relayMessage(target, payload, opts);
  }
};
export default socketHelper;
