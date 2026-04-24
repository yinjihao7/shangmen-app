/**
 * store.js - 本地存储工具（替代后端 API）
 * 所有数据存在 localStorage，刷新不丢失
 */
(function () {
  const PREFIX = 'shangmen_';

  // ── 通用 CRUD ──────────────────────────────────────────
  function getKey(table) { return PREFIX + table; }

  function getAll(table) {
    const raw = localStorage.getItem(getKey(table));
    return raw ? JSON.parse(raw) : [];
  }

  function saveAll(table, data) {
    localStorage.setItem(getKey(table), JSON.stringify(data));
  }

  // 查找单条
  window.Store_findOne = function (table, conditions) {
    return getAll(table).find(row =>
      Object.entries(conditions).every(([k, v]) => String(row[k]) === String(v))
    ) || null;
  };

  // 查找多条
  window.Store_findMany = function (table, conditions) {
    return getAll(table).filter(row =>
      Object.entries(conditions).every(([k, v]) => String(row[k]) === String(v))
    );
  };

  // 插入
  window.Store_insert = function (table, record) {
    const all = getAll(table);
    all.push(record);
    saveAll(table, all);
  };

  // 更新
  window.Store_update = function (table, conditions, updates) {
    const all = getAll(table);
    let changed = false;
    all.forEach(row => {
      if (Object.entries(conditions).every(([k, v]) => String(row[k]) === String(v))) {
        Object.assign(row, updates);
        changed = true;
      }
    });
    if (changed) saveAll(table, all);
  };

  // 删除
  window.Store_delete = function (table, conditions) {
    const all = getAll(table).filter(row =>
      !Object.entries(conditions).every(([k, v]) => String(row[k]) === String(v))
    );
    saveAll(table, all);
  };

  // ── 业务专用 ──────────────────────────────────────────

  // 生成唯一 ID
  window.Store_genId = function (prefix) {
    const ts = Date.now().toString();
    const rand = Math.floor(1000 + Math.random() * 9000);
    return prefix + ts + rand;
  };

  // 注册
  window.Store_register = function (username, password) {
    const existing = Store_findOne('users', { username });
    if (existing) return { success: false, message: '用户名已被注册' };
    const user = {
      id: Store_genId('USR'),
      username,
      password,
      role: 'user',
      status: 'active',
      created_at: new Date().toLocaleString('zh-CN')
    };
    Store_insert('users', user);
    return { success: true, message: '注册成功', user };
  };

  // 登录
  window.Store_login = function (username, password) {
    const user = Store_findOne('users', { username });
    if (!user) return { success: false, message: '用户名不存在' };
    if (user.password !== password) return { success: false, message: '密码错误' };
    if (user.status !== 'active') return { success: false, message: '账号已被禁用' };
    return { success: true, message: '登录成功', user };
  };

  // 订单：新增
  window.Store_addOrder = function (data) {
    const now = new Date().toLocaleString('zh-CN');
    const order = {
      id: Store_genId('ORD'),
      user_id: data.user_id,
      service_type: data.service_type,
      service_name: data.service_name,
      service_time: data.service_time,
      address: data.address,
      amount: data.amount,
      remark: data.remark || '',
      status: 'pending',
      extra: typeof data.extra === 'string' ? data.extra : JSON.stringify(data.extra || {}),
      created_at: now,
      updated_at: now
    };
    Store_insert('orders', order);
    return { success: true, order_id: order.id };
  };

  // 订单：查询（支持过滤）
  window.Store_getOrders = function (user_id, status) {
    let orders = getAll('orders');
    if (user_id) orders = orders.filter(o => String(o.user_id) === String(user_id));
    if (status) orders = orders.filter(o => o.status === status);
    return orders.sort((a, b) => b.created_at.localeCompare(a.created_at));
  };

  // 订单：取消
  window.Store_cancelOrder = function (order_id, user_id) {
    const order = Store_findOne('orders', { id: order_id });
    if (!order) return { success: false, message: '订单不存在' };
    if (String(order.user_id) !== String(user_id)) return { success: false, message: '无权操作' };
    if (['completed', 'cancelled'].includes(order.status)) {
      return { success: false, message: `订单当前「${order.status}」，无法取消` };
    }
    Store_update('orders', { id: order_id }, { status: 'cancelled', updated_at: new Date().toLocaleString('zh-CN') });
    return { success: true, message: '订单已取消' };
  };

  // 地址：查询
  window.Store_getAddresses = function (user_id) {
    const all = getAll('addresses').filter(a => String(a.user_id) === String(user_id));
    return all.sort((a, b) => {
      if (a.is_default === '1' && b.is_default !== '1') return -1;
      if (b.is_default === '1' && a.is_default !== '1') return 1;
      return b.created_at.localeCompare(a.created_at);
    });
  };

  // 地址：新增
  window.Store_addAddress = function (data) {
    // 如果设为默认，先取消其他默认
    if (data.is_default === '1') {
      Store_update('addresses', { user_id: data.user_id, is_default: '1' }, { is_default: '0' });
    }
    const addr = { ...data, id: Store_genId('ADDR'), created_at: new Date().toLocaleString('zh-CN') };
    Store_insert('addresses', addr);
    return { success: true, id: addr.id };
  };

  // 地址：修改
  window.Store_updateAddress = function (id, user_id, updates) {
    const addr = Store_findOne('addresses', { id });
    if (!addr) return { success: false, message: '地址不存在' };
    if (String(addr.user_id) !== String(user_id)) return { success: false, message: '无权修改' };
    if (updates.is_default === '1') {
      Store_update('addresses', { user_id, is_default: '1' }, { is_default: '0' });
    }
    Store_update('addresses', { id }, updates);
    return { success: true };
  };

  // 地址：删除
  window.Store_deleteAddress = function (id, user_id) {
    const addr = Store_findOne('addresses', { id });
    if (!addr) return { success: false, message: '地址不存在' };
    if (String(addr.user_id) !== String(user_id)) return { success: false, message: '无权删除' };
    Store_delete('addresses', { id });
    return { success: true };
  };

  // ── 示例数据（首次打开时自动填充）──────────────────────
  function initSampleData() {
    if (getAll('users').length > 0) return; // 已有数据，跳过

    // 示例用户
    Store_insert('users', { id: 'USR_demo', username: 'demo', password: '123456', role: 'user', status: 'active' });

    // 示例地址
    Store_insert('addresses', { id: 'ADDR_demo1', user_id: 'USR_demo', label: '家', contact: '张三', phone: '13800138000', city: '深圳市', district: '南山区', detail: '科技园南区A1栋1001', is_default: '1', created_at: new Date().toLocaleString('zh-CN') });

    // 示例订单
    Store_insert('orders', {
      id: 'ORD_demo1',
      user_id: 'USR_demo',
      service_type: 'cooking',
      service_name: '上门做饭',
      service_time: '2026-04-25 12:00',
      address: '深圳市南山区科技园A1栋',
      amount: '98',
      remark: '清淡口味',
      status: 'confirmed',
      extra: '{"cuisine":"家常菜","mealtype":"午餐","persons":3,"extras":["餐后清洁"]}',
      created_at: new Date(Date.now() - 86400000).toLocaleString('zh-CN'),
      updated_at: new Date().toLocaleString('zh-CN')
    });
    Store_insert('orders', {
      id: 'ORD_demo2',
      user_id: 'USR_demo',
      service_type: 'pet',
      service_name: '上门喂宠',
      service_time: '2026-04-26 09:00',
      address: '深圳市南山区科技园A1栋',
      amount: '59',
      remark: '猫咪+狗子各一只',
      status: 'pending',
      extra: '{"pet_type":"猫","pet_count":1,"pet_size":"中型","pet_services":["喂食","换水","陪玩"],"visit_times":2}',
      created_at: new Date().toLocaleString('zh-CN'),
      updated_at: new Date().toLocaleString('zh-CN')
    });
  }

  initSampleData();
})();
