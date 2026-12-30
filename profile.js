// Thông tin xe do người dùng nhập: kiểm tra và lưu trên máy.
(function (root) {
  const KEY = 'vehicleProfiles';
  const FIELDS = ['name', 'plate', 'leader', 'phone', 'members', 'maxPax'];

  // Bỏ ký tự HTML vì app chèn các chuỗi này vào innerHTML.
  const text = (s) => String(s || '').replace(/[<>"'`]/g, '').replace(/\s+/g, ' ').trim();

  function parse(input) {
    const value = {
      name: text(input.name),
      plate: text(input.plate).toUpperCase(),
      leader: text(input.leader),
      phone: String(input.phone || '').replace(/[^\d+]/g, ''),
      members: String(input.members || '').split(/[,\n]/).map(text).filter(Boolean),
      maxPax: Number(input.maxPax)
    };
    if (!value.name) return { error: 'Hãy nhập tên xe' };
    if (!value.leader) return { error: 'Hãy nhập tên trưởng xe' };
    if (value.phone && !/^\+?\d{9,12}$/.test(value.phone)) return { error: 'Số điện thoại không hợp lệ' };
    if (!Number.isInteger(value.maxPax) || value.maxPax < 1 || value.maxPax > 7) return { error: 'Số chỗ phải từ 1 đến 7' };
    if (value.members.length > value.maxPax) return { error: 'Số thành viên nhiều hơn số chỗ' };
    return { value };
  }

  function apply(vehicle, value) {
    for (const f of FIELDS) if (value[f] !== undefined) vehicle[f] = value[f];
    vehicle.checkedInPax = Math.min(vehicle.checkedInPax, vehicle.maxPax);
  }

  function read(storage) {
    try { return JSON.parse(storage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }

  function save(storage, id, value) {
    storage.setItem(KEY, JSON.stringify({ ...read(storage), [id]: value }));
  }

  function load(storage, vehicles) {
    const saved = read(storage);
    for (const v of vehicles) {
      if (!saved[v.id]) continue;
      const result = parse({ ...saved[v.id], members: (saved[v.id].members || []).join(',') });
      if (result.value) apply(v, result.value);
    }
  }

  const exported = { parse, apply, save, load };
  if (typeof module !== 'undefined') module.exports = exported;
  else root.ConvoyProfile = exported;
})(typeof window !== 'undefined' ? window : globalThis);
