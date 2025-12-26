import axios from "axios";

const BASE = import.meta.env.VITE_API_BASE;

export async function register(email, password) {
  const res = await axios.post(`${BASE}/api/auth/register`, {
    email,
    password,
  });
  return res.data;
}

export async function login(email, password) {
  const res = await axios.post(`${BASE}/api/auth/login`, { email, password });
  if (res.data.token) localStorage.setItem("token", res.data.token);
  return res.data;
}

export function logout() {
  localStorage.removeItem("token");
}

export function getToken() {
  return localStorage.getItem("token");
}

export async function getUsers() {
  const token = getToken();
  const res = await axios.get(`${BASE}/api/users`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.data;
}

export async function getMessages(userId) {
  const token = getToken();
  const res = await axios.get(`${BASE}/api/messages/${userId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.data;
}

export async function getProfile() {
  const token = getToken();
  const res = await axios.get(`${BASE}/api/users/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.data;
}

export async function updateProfile(data) {
  const token = getToken();
  const res = await axios.put(`${BASE}/api/users/me`, data, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.data;
}

export async function uploadFile(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append('file', file);
  const res = await axios.post(`${BASE}/api/upload`, formData, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'multipart/form-data',
    },
  });
  return res.data;
}

export async function uploadAvatar(file){
  const token = getToken();
  const formData = new FormData();
  formData.append('avatar', file);
  const res = await axios.put(`${BASE}/api/users/me/avatar`, formData, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'multipart/form-data',
    },
  });
  return res.data;
}

export async function createGroup(name, description, members){
  const token = getToken();
  const res = await axios.post(`${BASE}/api/groups`, {name,description,members},{
    headers: {Authorization: `Bearer ${token}`},
  });
  return res.data;
}

export async function getGroups(){
  const token = getToken();
  const res = await axios.get(`${BASE}/api/groups`,{
    headers: {Authorization: `Bearer ${token}`},
  });
  return res.data;
}

export async function getGroup(groupId){
  const token = getToken();
  const res = await axios.get(`${BASE}/api/groups/${groupId}`, {
    headers: {Authorization: `Bearer ${token}`},
  });
  return res.data;
}

export async function updateGroup(groupId, data){
  const token = getToken();
  const res = await axios.put(`${BASE}/api/groups/${groupId}`, data, {
    headers: {Authorization: `Bearer ${token}`},
  });
  return res.data;
}

export async function addGroupMembers(groupId, members){
  const token = getToken();
  const res = await axios.post(`${BASE}/api/groups/${groupId}/members`, {members}, {
    headers: {Authorization: `Bearer ${token}`},
  });
  return res.data;
}

export async function removeGroupMembers(groupId, memberId){
  const token = getToken();
  const res = await axios.delete(`${BASE}/api/groups/${groupId}/members/${memberId}`, {
    headers: {Authorization: `Bearer ${token}`},
  });
  return res.data;
}

export async function leaveGroup(groupId){
  const token = getToken();
  const res = await axios.post(`${BASE}/api/groups/${groupId}/leave`, {}, {
    headers: {Authorization: `Bearer ${token}`},
  });
  return res.data;
}

export async function deleteGroup(groupId){
  const token = getToken();
  const res = await axios.delete(`${BASE}/api/groups/${groupId}`, {
    headers: {Authorization: `Bearer ${token}`},
  });
  return res.data;
}

export async function getGroupMessages(groupId){
  const token = getToken();
  const res = await axios.get(`${BASE}/api/groups/${groupId}/messages`, {
    headers: {Authorization: `Bearer ${token}`},
  });
  return res.data;
}

export async function blockUser(userId){
  const token = getToken();
  const res = await axios.post(`${BASE}/api/block/${userId}`, {}, {
    headers: {Authorization: `Bearer ${token}`},
  });
  return res.data;
}

export async function unblockUser(userId){
  const token = getToken();
  const res = await axios.delete(`${BASE}/api/block/${userId}`, {
    headers: {Authorization: `Bearer ${token}`},
  });
  return res.data;
}

export async function getBlockedUsers(){
  const token = getToken();
  const res = await axios.get(`${BASE}/api/block`, {
    headers: {Authorization: `Bearer ${token}`},
  });
  return res.data;
}

export async function checkBlocked(userId){
  const token = getToken();
  const res = await axios.get(`${BASE}/api/block/${userId}`, {
    headers: {Authorization: `Bearer ${token}`},
  });
  return res.data;
}