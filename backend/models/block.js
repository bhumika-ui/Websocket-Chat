const { getPool } = require('../db');

const Block = {
    async create(blockerId, blockedId){
        const pool = getPool();
        await pool.execute(
            'INSERT IGNORE INTO blocked_users (blocker_id, blocked_id) VALUES (?,?)', [blockerId, blockedId]
        );
    },

    async remove(blockerId, blockedId){
        const pool = getPool();
        await pool.execute(
            'DELETE FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?', [blockerId, blockedId]
        );
    },

    async isBlocked(blockerId, blockedId){
        const pool = getPool();
        const [rows] = await pool.execute(
            'SELECT id FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?', [blockerId, blockedId]
        );
        return rows.length > 0;
    },

    async isBlockedEither(userId1, userId2){
        const pool = getPool();
        const [rows] = await pool.execute(
            'SELECT id FROM blocked_users WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)', [userId1, userId2, userId2, userId1]
        );
        return rows.length > 0;
    },

    async getBlockedUsers(blockerId){
        const pool = getPool();
        const [rows] = await pool.execute(
            'SELECT blocked_id FROM blocked_users WHERE blocker_id = ?', [blockerId]
        );
        return rows.map(r => r.blocked_id);
    },

    async getUsersWhoBlocked(userId){
        const pool = getPool();
        const [rows] = await pool.execute(
            'SELECT blocker_id FROM blocked_users WHERE blocked_id = ?', [userId]
        );
        return rows.map(r => r.blocker_id);
    }
};

module.exports = Block;