const express = require("express");
const router = express.Router();
const Group = require("../models/group");
const GroupMessage = require("../models/groupMessage");
const { verifyToken } = require("../auth");

const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "No token provided" });
  }
  const token = authHeader.split(" ")[1];
  const user = verifyToken(token);
  if (!user) {
    return res.status(401).json({ message: "Invalid token" });
  }
  req.user = user;
  next();
};

router.post("/", authMiddleware, async (req, res) => {
  try {
    const { name, description, members } = req.body;
    const admin = req.user.id;
    const allMembers = [...new Set([admin, ...(members || [])])];

    await Group.create({
      name,
      description,
      admin,
      members: allMembers,
    });

    const groups = await Group.find({ members: req.user.id });
    const populated = groups[groups.length - 1];
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/", authMiddleware, async (req, res) => {
  try {
    const groups = await Group.find({ members: req.user.id });
    res.json(groups);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:id", authMiddleware, async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ error: "Group not found" });
    if (!group.members.some((m) => m._id.toString() === req.user.id)) {
      return res.status(403).json({ error: "Not a member" });
    }
    res.json(group);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put("/:id", authMiddleware, async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ error: "Group not found" });
    if (group.admin._id.toString() !== req.user.id) {
      return res.status(403).json({ error: "Only admin can update" });
    }

    const { name, description } = req.body;
    if (name) group.name = name;
    if (description !== undefined) group.description = description;
    await group.save();

    const populated = await Group.findById(req.params.id);
    res.json(populated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:id/members", authMiddleware, async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ error: "Group not found" });
    if (group.admin._id.toString() !== req.user.id) {
      return res.status(403).json({ error: "Only admin can add members" });
    }

    const { members } = req.body;
    for(const memberId of members){
      await Group.addMember(req.params.id, memberId);
    }

    const populated = await Group.findById(req.params.id);
    res.json(populated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id/members/:memberId", authMiddleware, async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ error: "Group not found" });
    if (group.admin._id.toString() !== req.user.id) {
      return res.status(403).json({ error: "Only admin can remove members" });
    }
    if (req.params.memberId === group.admin._id.toString()) {
      return res.status(400).json({ error: "Cannot remove admin" });
    }

    await Group.removeMember(req.params.id, req.params.memberId);

    const populated = await Group.findById(req.params.id);
    res.json(populated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:id/leave", authMiddleware, async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ error: "Group not found" });
    if (group.admin._id.toString() === req.user.id) {
      return res.status(400).json({ error: "Admin cannot leave. Delete group instead." });
    }

    await Group.removeMember(req.params.id, req.user.id);
    res.json({ message: "Left group" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ error: "Group not found" });
    if (group.admin._id.toString() !== req.user.id) {
      return res.status(403).json({ error: "Only admin can delete" });
    }

    await GroupMessage.deleteMany({ group: req.params.id });
    await Group.findByIdAndDelete(req.params.id);
    res.json({ message: "Group deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:id/messages", authMiddleware, async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ error: "Group not found" });
    if (!group.members.some((m) => m._id.toString() === req.user.id)) {
      return res.status(403).json({ error: "Not a member" });
    }

    const messages = await GroupMessage.find({ group: req.params.id });

    const formatted = messages.map((m) => ({
      id: m._id.toString(),
      from: { id: m.from._id.toString(), email: m.from.email, name: m.from.name, avatar: m.from.avatar },
      message: m.message,
      edited: m.edited,
      fileUrl: m.fileUrl,
      fileName: m.fileName,
      fileType: m.fileType,
      time: m.createdAt.toISOString(),
    }));
    res.json(formatted);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
