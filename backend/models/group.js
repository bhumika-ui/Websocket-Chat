const { getPool } = require('../db');

const Group = {
  async create({ name, description = '', admin, members = [] }) {
    const pool = getPool();
    const [result] = await pool.execute(
      'INSERT INTO groups_table (name, description, admin_id) VALUES (?, ?, ?)',
      [name, description, admin]
    );
    const groupId = result.insertId;

    for (const memberId of members) {
      await pool.execute(
        'INSERT INTO group_members (group_id, user_id) VALUES (?, ?)',
        [groupId, memberId]
      );
    }

    return { _id: groupId, id: groupId, name, description, admin, members };
  },

  async findById(id) {
    const pool = getPool();
    const [groups] = await pool.execute('SELECT * FROM groups_table WHERE id = ?', [id]);
    if (!groups[0]) return null;

    const group = groups[0];
    const [members] = await pool.execute(
      'SELECT u.id, u.email, u.name, u.avatar FROM group_members gm JOIN users u ON gm.user_id = u.id WHERE gm.group_id = ?',
      [id]
    );

    const [admin] = await pool.execute('SELECT id, email, name, avatar FROM users WHERE id = ?', [group.admin_id]);

    return {
      _id: group.id,
      id: group.id,
      name: group.name,
      description: group.description,
      avatar: group.avatar,
      admin: admin[0] ? { _id: admin[0].id, ...admin[0] } : null,
      members: members.map(m => ({ _id: m.id, ...m })),
      createdAt: group.created_at,
      updatedAt: group.updated_at,
      save: async function() {
        await pool.execute(
          'UPDATE groups_table SET name = ?, description = ? WHERE id = ?',
          [this.name, this.description, this._id]
        );
      }
    };
  },

  async find(conditions) {
    const pool = getPool();
    let groups = [];

    if (conditions.members) {
      const [rows] = await pool.execute(`
        SELECT DISTINCT g.* FROM groups_table g
        JOIN group_members gm ON g.id = gm.group_id
        WHERE gm.user_id = ?
        ORDER BY g.updated_at DESC
      `, [conditions.members]);
      groups = rows;
    }

    const result = [];
    for (const group of groups) {
      const populated = await Group.findById(group.id);
      if (populated) result.push(populated);
    }
    return result;
  },

  async findByIdAndDelete(id) {
    const pool = getPool();
    await pool.execute('DELETE FROM group_members WHERE group_id = ?', [id]);
    await pool.execute('DELETE FROM groups_table WHERE id = ?', [id]);
  },

  async addMember(groupId, userId) {
    const pool = getPool();
    await pool.execute('INSERT IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)', [groupId, userId]);
  },

  async removeMember(groupId, userId) {
    const pool = getPool();
    await pool.execute('DELETE FROM group_members WHERE group_id = ? AND user_id = ?', [groupId, userId]);
  }
};

module.exports = Group;
