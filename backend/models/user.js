const { getPool } = require('../db');

const User = {
  async create({ email, password, name = '', about = 'Hey there! Im using ChatApp', avatar = null }){
    const pool = getPool();
    const [result] = await pool.execute(
      'INSERT INTO users(email, password, name, about, avatar) VALUES(?,?,?,?,?)',
      [email,password,name,about,avatar]
    );
    return { id: result.insertId, email, name, about, avatar };
  },

  async findOne(conditions){
    const pool = getPool();
    if(conditions.email){
      const[rows] = await pool.execute('SELECT * FROM users WHERE email = ?', [conditions.email]);
      return rows[0] || null;
    }
    return null;
  },

  async findById(id){
    const pool = getPool();
    const [rows] = await pool.execute('SELECT * FROM users WHERE id = ?', [id]);
    return rows[0] || null;
  },

  async findByIdAndUpdate(id, updateData, options = {}){
    const pool = getPool();
    const fields = [];
    const values = [];

    for (const [key,value] of Object.entries(updateData)){
      fields.push(`${key} = ?`);
      values.push(value);
    }

    if(fields.length > 0){
      values.push(id);
      await pool.execute(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);
    }

    if(options.new){
      return await User.findById(id);
  }
  return null;
},

async find(conditions = {}, excludeFields = {}){
  const pool = getPool();
  let query = 'SELECT id, email, name, about, avatar, created_at, updated_at FROM users';
  const values = [];

  if(conditions._id && conditions._id.$ne){
    query += ' WHERE id != ?';
    values.push(conditions._id.$ne);
  }

  const[rows] = await pool.execute(query, values);
  return rows.map(row => ({ ...row, _id: row.id }));
}
};

module.exports = User;
