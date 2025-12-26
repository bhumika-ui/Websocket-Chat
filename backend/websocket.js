const WebSocket = require("ws");
const { verifyToken } = require("./auth");
const { randomUUID } = require("crypto");
const Message = require("./models/message");
const Group = require("./models/group");
const GroupMessage = require("./models/groupMessage");
const Block = require("./models/block");

// Map userId -> {ws, email}
const clients = new Map();

const presence = {};

function initWebSocket(server) {
  const wss = new WebSocket.Server({ server });

  wss.on("connection", (ws, req) => {
    let token = null;
    try {
      const url = new URL(req.url, "http://localhost");
      token = url.searchParams.get("token");
    } catch (err) {
      console.warn("Failed to parse token", err);
    }

    const user = verifyToken(token);
    if (!user) {
      try {
        ws.send(
          JSON.stringify({ type: "error", message: "Authentication failed" })
        );
      } catch (e) {}
      ws.close(1008, "Authentication failed");
      return;
    }

    const userId = String(user.id);
    clients.set(userId, { ws, email: user.email });

    presence[userId] = "online";

    const onlineUsersList = [];
    for (const [uid, client] of clients.entries()) {
      if (uid !== userId && presence[uid] === "online") {
        onlineUsersList.push({
          userId: uid,
          email: client.email,
          status: "online",
        });
      }
    }
    if (onlineUsersList.length > 0) {
      ws.send(JSON.stringify({ type: "online_users", users: onlineUsersList }));
    }

    broadcast({
      type: "presence",
      userId,
      email: user.email,
      status: "online",
    });

    broadcast({ type: "system", message: `${user.email} joined` });

    ws.on("message", (raw) => {
      let payload;
      try {
        payload = JSON.parse(raw);
      } catch (err) {
        try {
          ws.send(JSON.stringify({ type: "error", message: "Invalid Json" }));
        } catch (e) {}
        return;
      }

      try {
        handleMessage(user, payload);
      } catch (err) {
        console.error("Error handling WS message", err);
        try {
          ws.send(JSON.stringify({ type: "error", message: "Server error" }));
        } catch (e) {}
      }
    });

    ws.on("close", () => {
      clients.delete(userId);

      presence[userId] = "offline";

      broadcast({
        type: "presence",
        userId,
        email: user.email,
        status: "offline",
      });

      broadcast({ type: "system", message: `${user.email} left` });
    });

    ws.on("error", (err) => {
      console.error("WS error", err);
    });
  });

  function broadcast(obj) {
    const str = JSON.stringify(obj);
    for (const [_, client] of clients.entries()) {
      try {
        if (client.ws && client.ws.readyState === WebSocket.OPEN) {
          client.ws.send(str);
        }
      } catch (err) {}
    }
  }

  async function handleMessage(user, payload) {
    if (!payload || typeof payload !== "object") return;

    if (payload.type === "typing") {
      broadcast({
        type: "typing",
        from: {
          id: String(user.id),
          email: user.email,
        },
        isTyping: Boolean(payload.isTyping),
      });
      return;
    }

    if (payload.type === "private_message") {
      const targetId = String(payload.to);
      const target = clients.get(targetId);
      const time = new Date().toISOString();

      const isBlocked = await Block.isBlockedEither(user.id, targetId);
      if (isBlocked) {
        const sender = clients.get(String(user.id));
        if (sender && sender.ws.readyState === WebSocket.OPEN) {
          sender.ws.send(JSON.stringify({ 
            type: "error", 
            message: "Cannot send message. User is blocked." 
          }));
        }
        return;
      }

      const savedMsg = await Message.create({
        from: user.id,
        to: targetId,
        message: payload.message || "",
        fileUrl: payload.fileUrl || null,
        fileName: payload.fileName || null,
        fileType: payload.fileType || null,
        replyToId: payload.replyToId || null,
        replyToMessage: payload.replyToMessage || null,
        replyToSender: payload.replyToSender || null,
      });

      const privateMsg = {
        type: "private_message",
        id: savedMsg.id.toString(),
        from: {
          id: String(user.id),
          email: user.email,
        },
        to: targetId,
        message: payload.message || "",
        fileUrl: payload.fileUrl || null,
        fileName: payload.fileName || null,
        fileType: payload.fileType || null,
        replyToId: payload.replyToId || null,
        replyToMessage: payload.replyToMessage || null,
        replyToSender: payload.replyToSender || null,
        status: "sent",
        time,
      };

      if (target && target.ws.readyState === WebSocket.OPEN) {
        target.ws.send(JSON.stringify(privateMsg));
      }

      const sender = clients.get(String(user.id));
      if (sender && sender.ws.readyState === WebSocket.OPEN) {
        sender.ws.send(JSON.stringify(privateMsg));
      }
      return;
    }

    if (payload.type === "private_typing") {
      const targetId = String(payload.to);
      const target = clients.get(targetId);

      const isBlocked = await Block.isBlockedEither(user.id, targetId);
      if (isBlocked) return;

      if (target && target.ws.readyState === WebSocket.OPEN) {
        target.ws.send(
          JSON.stringify({
            type: "private_typing",
            from: {
              id: String(user.id),
              email: user.email,
            },
            isTyping: Boolean(payload.isTyping),
          })
        );
      }
      return;
    }

    if (payload.type === "private_edit") {
      const targetId = String(payload.to);

      await Message.findByIdAndUpdate(payload.id, {
        message: payload.newText,
        edited: true,
      });

      const editMsg = {
        type: "private_edit",
        id: payload.id,
        newText: payload.newText,
        conversationWith: targetId,
      };

      const target = clients.get(targetId);
      if (target && target.ws.readyState === WebSocket.OPEN) {
        target.ws.send(
          JSON.stringify({ ...editMsg, conversationWith: String(user.id) })
        );
      }

      const sender = clients.get(String(user.id));
      if (sender && sender.ws.readyState === WebSocket.OPEN) {
        sender.ws.send(JSON.stringify(editMsg));
      }
      return;
    }

    if (payload.type === "private_delete") {
      const targetId = String(payload.to);

      await Message.findByIdAndDelete(payload.id);

      const deleteMsg = {
        type: "private_delete",
        id: payload.id,
        conversationWith: targetId,
      };

      const target = clients.get(targetId);
      if (target && target.ws.readyState === WebSocket.OPEN) {
        target.ws.send(
          JSON.stringify({ ...deleteMsg, conversationWith: String(user.id) })
        );
      }

      const sender = clients.get(String(user.id));
      if (sender && sender.ws.readyState === WebSocket.OPEN) {
        sender.ws.send(JSON.stringify(deleteMsg));
      }
      return;
    }

    if (payload.type === "edit_message") {
      broadcast({
        type: "message_edit",
        id: payload.id,
        newText: payload.newText,
      });
      return;
    }

    if (payload.type === "delete_message") {
      broadcast({
        type: "message_delete",
        id: payload.id,
      });
      return;
    }

    if(payload.type === "message_delivered"){
      const senderId = String(payload.senderId)
      const messageId = payload.messageId;

      await Message.updateStatus(messageId, 'delivered');

      const sender = clients.get(senderId);
      if(sender && sender.ws.readyState === WebSocket.OPEN){
        sender.ws.send(JSON.stringify({
          type: "message_status_update",
          messageId: messageId,
          status: "delivered",
        }));
      }
      return;
    }

    if(payload.type === "messages_read"){
      const senderId = String(payload.senderId)

      await Message.updateStatusBulk(senderId, user.id, 'read');

      const sender = clients.get(senderId);
      if(sender && sender.ws.readyState === WebSocket.OPEN){
        sender.ws.send(JSON.stringify({
          type: "messages_read_update",
          by: String(user.id)
        }));
      }
      return;
    }

    if(payload.type === "call_request"){
      const targetId = String(payload.to);
      const target = clients.get(targetId);

      if(target && target.ws.readyState === WebSocket.OPEN){
        target.ws.send(JSON.stringify({
          type: "call_request",
          from: { id: String(user.id), email: user.email },
          callType: payload.callType
        }));
      }
      return;
    }

    if(payload.type === "call_response"){
      const targetId = String(payload.to);
      const target = clients.get(targetId);

      if(target && target.ws.readyState === WebSocket.OPEN){
        target.ws.send(JSON.stringify({
           type: "call_response",
           from: { id: String(user.id), email: user.email },
           accepted: payload.accepted
        }));
      }
      return;
    }

    if(payload.type === "webrtc_offer"){
      const targetId = String(payload.to);
      const target = clients.get(targetId);

      if(target && target.ws.readyState === WebSocket.OPEN){
        target.ws.send(JSON.stringify({
          type: "webrtc_offer",
          from: { id: String(user.id), email: user.email },
          offer: payload.offer,
          callType: payload.callType
        }));
      }
      return;
    }

    if(payload.type === "webrtc_answer"){
      const targetId = String(payload.to);
      const target = clients.get(targetId);

      if(target && target.ws.readyState === WebSocket.OPEN){
        target.ws.send(JSON.stringify({
          type: "webrtc_answer",
          from: { id: String(user.id), email: user.email },
          answer: payload.answer
        }));
      }
      return;
    }

    if(payload.type === "webrtc_ice"){
      const targetId = String(payload.to);
      const target = clients.get(targetId);

      if(target && target.ws.readyState === WebSocket.OPEN){
        target.ws.send(JSON.stringify({
          type: "webrtc_ice",
          from: { id: String(user.id), email: user.email },
          candidate: payload.candidate
        }));
      }
      return;
    }

    if(payload.type === "call_end"){
      const targetId = String(payload.to);
      const target = clients.get(targetId);

      if(target && target.ws.readyState === WebSocket.OPEN){
        target.ws.send(JSON.stringify({
          type: "call_end",
          from: { id: String(user.id), email: user.email }
        }));
      }
      return;
    }

    if (payload.type === "group_message") {
      const groupId = payload.groupId;
      const group = await Group.findById(groupId);
      if (!group || !group.members.some(m => m._id.toString() === user.id)) return;

      const savedMsg = await GroupMessage.create({
        group: groupId,
        from: user.id,
        message: payload.message || "",
        fileUrl: payload.fileUrl || null,
        fileName: payload.fileName || null,
        fileType: payload.fileType || null,
      });

      const groupMsg = {
        type: "group_message",
        id: savedMsg.id.toString(),
        groupId,
        from: { id: String(user.id), email: user.email },
        message: payload.message || "",
        fileUrl: payload.fileUrl || null,
        fileName: payload.fileName || null,
        fileType: payload.fileType || null,
        time: new Date().toISOString(),
      };

      for (const memberId of group.members) {
        const memberClient = clients.get(memberId._id.toString());
        if (memberClient && memberClient.ws.readyState === WebSocket.OPEN) {
          memberClient.ws.send(JSON.stringify(groupMsg));
        }
      }
      return;
    }

    if (payload.type === "group_typing") {
      const group = await Group.findById(payload.groupId);
      if (!group || !group.members.some(m => m._id.toString() === user.id)) return;

      const typingMsg = {
        type: "group_typing",
        groupId: payload.groupId,
        from: { id: String(user.id), email: user.email },
        isTyping: Boolean(payload.isTyping),
      };

      for (const memberId of group.members) {
        if (memberId.toString() === user.id) continue;
        const memberClient = clients.get(memberId._id.toString());
        if (memberClient && memberClient.ws.readyState === WebSocket.OPEN) {
          memberClient.ws.send(JSON.stringify(typingMsg));
        }
      }
      return;
    }

    if (payload.type === "group_edit") {
      const msg = await GroupMessage.findById(payload.id);
      if (!msg || msg.from.toString() !== user.id) return;

      await GroupMessage.findByIdAndUpdate(payload.id, { message: payload.newText, edited: true });
      const group = await Group.findById(msg.group);

      const editMsg = { type: "group_edit", id: payload.id, groupId: msg.group.toString(), newText: payload.newText };
      for (const memberId of group.members) {
        const memberClient = clients.get(memberId._id.toString());
        if (memberClient && memberClient.ws.readyState === WebSocket.OPEN) {
          memberClient.ws.send(JSON.stringify(editMsg));
        }
      }
      return;
    }

    if (payload.type === "group_delete") {
      const msg = await GroupMessage.findById(payload.id);
      if (!msg || msg.from.toString() !== user.id) return;

      const group = await Group.findById(msg.group);
      await GroupMessage.findByIdAndDelete(payload.id);

      const deleteMsg = { type: "group_delete", id: payload.id, groupId: msg.group.toString() };
      for (const memberId of group.members) {
        const memberClient = clients.get(memberId._id.toString());
        if (memberClient && memberClient.ws.readyState === WebSocket.OPEN) {
          memberClient.ws.send(JSON.stringify(deleteMsg));
        }
      }
      return;
    }

    if(payload.type === "user_blocked"){
      const targetId = String(payload.userId);
      const target = clients.get(targetId);

      if(target && target.ws.readyState === WebSocket.OPEN){
        target.ws.send(JSON.stringify({
          type: "user_blocked_you",
          by: String(user.id)
        }));
      }
      return;
    }

    if(payload.type === "user_unblocked"){
      const targetId = String(payload.userId);
      const target = clients.get(targetId);

      if(target && target.ws.readyState === WebSocket.OPEN){
        target.ws.send(JSON.stringify({
          type: "user_unblocked_you",
          by: String(user.id)
        }));
      }
      return;
    }

    if (payload.type === "message") {
      const id = payload.id || randomUUID();
      const out = {
        type: "message",
        id,
        from: { id: String(user.id), email: user.email },
        message: String(payload.message || ""),
        time: new Date().toISOString(),
        date: new Date().toLocaleDateString(),
      };
      broadcast(out);
    } else {
      const client = clients.get(String(user.id));
      if (client && client.ws && client.ws.readyState === WebSocket.OPEN) {
        try {
          client.ws.send(
            JSON.stringify({ type: "error", message: "Unknown message type" })
          );
        } catch (e) {}
      }
    }
  }

  console.log("WebSocket server initialized");
}

module.exports = { initWebSocket };
