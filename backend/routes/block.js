const express = require("express");
const router = express.Router();
const Block = require('../models/block');
const { verifyToken } = require('../auth');

const authMiddleware = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if(!authHeader || !authHeader.startsWith('Bearer ')){
        return res.status(401).json({ message: 'No token provided' });
    }
    const token = authHeader.split(' ')[1];
    const user = verifyToken(token);
    if(!user){
        return res.status(401).json({ message: 'Invalid token' });
    }
    req.user = user;
    next();
};

router.post('/:userId', authMiddleware, async (req, res) => {
    try{
        const blockedId = req.params.userId;
        const blockerId = req.user.id;

        if(blockerId === blockedId){
            return res.status(400).json({ message: 'Cannot block yourself' });
        }

        await Block.create(blockerId, blockedId);
        res.json({ message: 'User blocked' });
    } catch(err){
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
});

router.delete('/:userId', authMiddleware, async(req, res) => {
    try{
        const blockedId = req.params.userId;
        const blockerId = req.user.id;

        await Block.remove(blockerId, blockedId);
        res.json({ message: 'User unblocked' });
    } catch(err){
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
});

router.get('/', authMiddleware, async(req, res) => {
    try{
        const blockedIds = await Block.getBlockedUsers(req.user.id);
        res.json(blockedIds);
    } catch(err){
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
});

router.get('/:userId', authMiddleware, async(req, res) => {
    try{
        const isBlocked = await Block.isBlocked(req.user.id, req.params.userId);
        res.json({ isBlocked });
    } catch(err){
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;
