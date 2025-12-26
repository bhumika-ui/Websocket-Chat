const express = require('express');
const Message = require("../models/message");
const { verifyToken } = require("../auth");

const router = express.Router();

const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if(!authHeader || !authHeader.startsWith("Bearer ")){
    return res.status(401).json({ message: "No token provided" });
  }

  const token = authHeader.split(" ")[1];
  const user =  verifyToken(token);
  if(!user){
    return res.status(401).json({ message: "Invalid token" });
  }

  req.user = user;
  next();
};

router.get("/:userId", authMiddleware, async(req, res) => {
  try{
    const otherUserId = req.params.userId;
    const currentUserId = req.user.id;

    const messages = await Message.find({
      currentUserId,
      otherUserId
    });

    const formatted = messages.map((m) => ({
      id: m._id.toString(),
      from: { id: m.from._id.toString(), email: m.from.email },
      to: m.to._id.toString(),
      message: m.message,
      time: m.createdAt.toISOString(),
      edited: m.edited,
      fileUrl: m.fileUrl || null,
      fileName: m.fileName || null,
      fileType: m.fileType || null,
      replyToId: m.replyToId || null,
      replyToMessage: m.replyToMessage || null,
      replyToSender: m.replyToSender || null,
      status: m.status || 'sent',
    }));

    return res.json(formatted);
  } catch(err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;