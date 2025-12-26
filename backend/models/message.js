const { getPool } = require('../db');

const Message = {
  async create({ from, to, message = '', fileUrl = null, fileName = null, fileType = null, replyToId= null, replyToMessage = null, replyToSender = null }){
    const pool = getPool();
    const [result] = await pool.execute(
      'INSERT INTO messages(from_user_id, to_user_id, message, file_url, file_name, file_type, reply_to_id, reply_to_message, reply_to_sender, status) VALUES(?,?,?,?,?,?,?,?,?,?)',
      [from, to , message, fileUrl, fileName, fileType, replyToId, replyToMessage, replyToSender, 'sent']
    );
    return {
      _id: result.insertId,
      id: result.insertId,
      from,
      to,
      message,
      fileUrl,
      fileName,
      fileType,
      replyToId,
      replyToMessage,
      replyToSender,
      status: 'sent',
      edited: false
    };
  },

  async find(conditions){
    const pool = getPool();
    const [rows] = await pool.execute(
      `SELECT m.*, 
      m.reply_to_id, m.reply_to_message, m.reply_to_sender,
      u1.email as from_email, u1.id as from_id,
      u2.email as to_email, u2.id as to_id
      FROM messages m
      JOIN users u1 ON m.from_user_id = u1.id
      JOIN users u2 ON m.to_user_id = u2.id
       WHERE (m.from_user_id = ? AND m.to_user_id = ?)
               OR (m.from_user_id = ? AND m.to_user_id = ?)
            ORDER BY m.created_at ASC
            LIMIT 100
        `,
      [
        conditions.currentUserId,
        conditions.otherUserId,
        conditions.otherUserId,
        conditions.currentUserId,
      ]
    );

    return rows.map((row) => ({
      _id: row.id,
      from: { _id: row.from_id, email: row.from_email },
      to: { _id: row.to_id, email: row.to_email },
      message: row.message,
      edited: row.edited,
      fileUrl: row.file_url,
      fileName: row.file_name,
      fileType: row.file_type,
      replyToId: row.reply_to_id,
      replyToMessage: row.reply_to_message,
      replyToSender: row.reply_to_sender,
      status: row.status,
      createdAt: row.created_at,
    }));
  },

  async findByIdAndUpdate(id, updateData){
      const pool = getPool();
      const fields = [];
      const values = [];

      if(updateData.message !== undefined){
        fields.push('message = ?');
        values.push(updateData.message);
      }
      if(updateData.edited !== undefined){
        fields.push('edited = ?');
        values.push(updateData.edited);
      }

      if(fields.length > 0){
        values.push(id);
        await pool.execute(`UPDATE messages SET ${fields.join(', ')} WHERE id = ?`, values);
      }
  },

  async findByIdAndDelete(id){
    const pool = getPool();
    await pool.execute('DELETE FROM messages WHERE id = ?', [id]);
  },

  async updateStatus(messageId, status){
    const pool = getPool();
    await pool.execute(
      'UPDATE messages SET status = ? WHERE id = ?',
      [status, messageId]
    );
  },

  async updateStatusBulk(fromUserId, toUserId, status){
    const pool = getPool();
    await pool.execute(
      'UPDATE messages SET status = ? WHERE from_user_id = ? AND to_user_id = ? AND status != ?',
      [status, fromUserId, toUserId, status]
    );
  }
};

module.exports = Message;

 