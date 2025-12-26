const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET;
if(!SECRET) throw new Error('JWT_SECRET evironenment variable not set');

function generateToken(user){
    return jwt.sign({id: String(user.id), email: user.email}, SECRET, {expiresIn: '7d'});
}

function verifyToken(token){
    try{
        return jwt.verify(token,SECRET);
    } catch(err) {
        return null;
    }
}

module.exports = {generateToken, verifyToken};