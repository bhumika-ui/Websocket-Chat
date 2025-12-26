const express = require('express');
const router = express.Router();
const { upload, cloudinary } = require('../config/cloudinary');
const { verifyToken } = require('../auth');

const authMiddleware = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'No token provided' });
    }
    const token = authHeader.split(' ')[1];
    const user = verifyToken(token);
    if (!user) {
        return res.status(401).json({ message: 'Invalid token' });
    }
    req.user = user;
    next();
};

router.post('/', authMiddleware, upload.single('file'), async(req, res) => {
    try{
        if(!req.file){
            return res.status(400).json({ message: 'No file upload'});
        }

        res.json({
            url: req.file.path,
            publicId: req.file.filename,
            orignalName: req.file.orignalname,
            size: req.file.size,
        });
    } catch (err) {
        console.error('Upload error:', err);
        res.status(500).json({ message: 'Upload failed' });
    }
});

router.delete('/:publicId', authMiddleware, async(req,res) => {
    try{
        await cloudinary.uploader.destroy(req.params.publicId);
        res.json({ message: 'File deleted' });
    } catch (err) {
        console.error('Delete error:', err);
        res.status(500).json({ message: 'Delete failed' });
    }
});

module.exports = router;