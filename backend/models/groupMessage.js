const { getPool } = require('../db');

const GroupMessage = {
  async create({
    group,
    from,
    message = "",
    fileUrl = null,
    fileName = null,
    fileType = null,
  }) {
    const pool = getPool();
    const [result] = await pool.execute(
      "INSERT INTO group_messages (group_id, from_user_id, message, file_url, file_name, file_type) VALUES (?,?,?,?,?,?)",
      [group, from, message, fileUrl, fileName, fileType]
    );
    return {
      _id: result.insertId,
      id: result.insertId,
      group,
      from,
      message,
      fileUrl,
      fileName,
      fileType,
      edited: false,
    };
  },

  async find(conditions) {
    const pool = getPool();
    const [rows] = await pool.execute(
      `
      SELECT gm.*, u.email, u.name, u.avatar
      FROM group_messages gm
      JOIN users u ON gm.from_user_id = u.id
      WHERE gm.group_id = ?
      ORDER BY gm.created_at ASC
      `,
      [conditions.group]
    );

    return rows.map((row) => ({
      _id: row.id,
      from: {
        _id: row.from_user_id,
        email: row.email,
        name: row.name,
        avatar: row.avatar,
      },
      group: row.group_id,
      message: row.message,
      edited: row.edited,
      fileUrl: row.file_url,
      fileName: row.file_name,
      fileType: row.file_type,
      createdAt: row.created_at,
    }));
  },

  async findById(id) {
    const pool = getPool();
    const [rows] = await pool.execute(
      "SELECT * FROM group_messages WHERE id = ?",                  
      [id]
    );
    if (!rows[0]) return null;
    return {
      _id: rows[0].id,
      from: rows[0].from_user_id,
      group: rows[0].group_id,
      message: rows[0].message,
    };
  },

  async findByIdAndUpdate(id, updateData) {
    const pool = getPool();
    const fields = [];
    const values = [];

    if (updateData.message !== undefined) {
      fields.push("message = ?");
      values.push(updateData.message);
    }
    if (updateData.edited !== undefined) {
      fields.push("edited = ?");
      values.push(updateData.edited);
    }

    if (fields.length > 0) {
      values.push(id);
      await pool.execute(
        `UPDATE group_messages SET ${fields.join(", ")} WHERE id = ?`,
        values
      );
    }
  },

  async findByIdAndDelete(id) {
    const pool = getPool();
    await pool.execute("DELETE FROM group_messages WHERE id = ?", [id]);
  },

  async deleteMany(conditions) {
    const pool = getPool();
    if (conditions.group) {
      await pool.execute("DELETE FROM group_messages WHERE group_id = ?", [
        conditions.group,
      ]);
    }
  },
};

module.exports = GroupMessage;