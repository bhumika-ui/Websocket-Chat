const express = require("express");
const User = require("../models/user");
const Block = require("../models/block");
const { verifyToken } = require("../auth");
const { upload } = require('../config/cloudinary');

const router = express.Router();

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

router.get("/", authMiddleware, async (req, res) => {
  try {
    const users = await User.find(
      { _id: { $ne: req.user.id } },
      { password: 0 }
    );

    const blockedByUsers = await Block.getUsersWhoBlocked(req.user.id);

    const usersWithPrivacy = users.map(user => {
      if(blockedByUsers.includes(user._id) || blockedByUsers.includes(Number(user._id))) {
        return {
          ...user,
          avatar:null,
          about: ""
        };
      }
      return user;
    })
    
    return res.json(usersWithPrivacy);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

router.get("/me", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id, { password: 0 });
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    return res.json(user);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

router.put("/me", authMiddleware, async (req, res) => {
  try {
    const { name, about } = req.body;
    const updateData = {};
    
    if (name !== undefined) updateData.name = name;
    if (about !== undefined) updateData.about = about;

    const user = await User.findByIdAndUpdate(
      req.user.id,
      updateData,
      { new: true, select: "-password" }
    );

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.json(user);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
});

router.put('/me/avatar', authMiddleware, upload.single('avatar'), async(req,res) => {
  try{
    if(!req.file){
      return res.status(400).json({ message: 'No file upload' });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { avatar: req.file.path },
      { new: true, select:'-password' }
    );

    if(!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.json(user);
  } catch(err) {
    console.error(err);
    return res.status(500).json({ message: 'Upload failed' });
  }
});

module.exports = router;
