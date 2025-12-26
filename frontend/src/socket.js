let socket = null;

export function connect() {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("No auth token found");

  const base = import.meta.env.VITE_WS;
  socket = new WebSocket(`${base}?token=${token}`);
  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnect() {
  if (socket) {
    try {
      socket.close();
    } catch (e) {}
    socket = null;
  }
}
