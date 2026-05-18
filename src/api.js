const isNative = () => {
  try {
    return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  } catch { return false; }
};

const BASE = '/api';

async function http(url, options = {}) {
  const res = await fetch(`${BASE}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '请求失败' }));
    throw new Error(err.error || '请求失败');
  }
  return res.json();
}

let _localApi = null;

async function getLocalApi() {
  if (!_localApi) {
    const mod = await import('./services/api-local.js');
    _localApi = mod.localApi;
  }
  return _localApi;
}

function proxy(name) {
  return async (...args) => {
    if (isNative()) {
      const la = await getLocalApi();
      return la[name](...args);
    }
    const httpMethods = {
      getStats: () => http('/dashboard/stats'),
      getRooms: () => http('/rooms'),
      getRoom: (id) => http(`/rooms/${id}`),
      createRoom: (data) => http('/rooms', { method: 'POST', body: JSON.stringify(data) }),
      updateRoom: (id, data) => http(`/rooms/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
      deleteRoom: (id) => http(`/rooms/${id}`, { method: 'DELETE' }),
      getTenants: () => http('/tenants'),
      createTenant: (data) => http('/tenants', { method: 'POST', body: JSON.stringify(data) }),
      updateTenant: (id, data) => http(`/tenants/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
      deleteTenant: (id) => http(`/tenants/${id}`, { method: 'DELETE' }),
      getLeases: () => http('/leases'),
      getActiveLeases: () => http('/leases/active'),
      createLease: (data) => http('/leases', { method: 'POST', body: JSON.stringify(data) }),
      updateLease: (id, data) => http(`/leases/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
      checkoutLease: (id, data) => http(`/leases/${id}/checkout`, { method: 'PUT', body: JSON.stringify(data) }),
      getRentRecords: (params = {}) => http(`/rent-records?${new URLSearchParams(params).toString()}`),
      createRentRecord: (data) => http('/rent-records', { method: 'POST', body: JSON.stringify(data) }),
      batchCreateRent: (data) => http('/rent-records/batch', { method: 'POST', body: JSON.stringify(data) }),
      payRent: (id, data) => http(`/rent-records/${id}/pay`, { method: 'PUT', body: JSON.stringify(data) }),
      getUtilityRecords: (params = {}) => http(`/utility-records?${new URLSearchParams(params).toString()}`),
      getPrevReading: (params) => http(`/utility-records/prev-reading?${new URLSearchParams(params).toString()}`),
      createUtilityRecord: (data) => http('/utility-records', { method: 'POST', body: JSON.stringify(data) }),
      updateUtilityRecord: (id, data) => http(`/utility-records/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
      payUtility: (id, data) => http(`/utility-records/${id}/pay`, { method: 'PUT', body: JSON.stringify(data) }),
      deleteUtilityRecord: (id) => http(`/utility-records/${id}`, { method: 'DELETE' }),
      getFurniture: (params = {}) => http(`/furniture?${new URLSearchParams(params).toString()}`),
      createFurniture: (data) => http('/furniture', { method: 'POST', body: JSON.stringify(data) }),
      updateFurniture: (id, data) => http(`/furniture/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
      deleteFurniture: (id) => http(`/furniture/${id}`, { method: 'DELETE' }),
    };
    return httpMethods[name](...args);
  };
}

export const api = {
  getStats: proxy('getStats'),
  getRooms: proxy('getRooms'),
  getRoom: proxy('getRoom'),
  createRoom: proxy('createRoom'),
  updateRoom: proxy('updateRoom'),
  deleteRoom: proxy('deleteRoom'),
  getTenants: proxy('getTenants'),
  createTenant: proxy('createTenant'),
  updateTenant: proxy('updateTenant'),
  deleteTenant: proxy('deleteTenant'),
  getLeases: proxy('getLeases'),
  getActiveLeases: proxy('getActiveLeases'),
  createLease: proxy('createLease'),
  updateLease: proxy('updateLease'),
  checkoutLease: proxy('checkoutLease'),
  getRentRecords: proxy('getRentRecords'),
  createRentRecord: proxy('createRentRecord'),
  batchCreateRent: proxy('batchCreateRent'),
  payRent: proxy('payRent'),
  getUtilityRecords: proxy('getUtilityRecords'),
  getPrevReading: proxy('getPrevReading'),
  createUtilityRecord: proxy('createUtilityRecord'),
  updateUtilityRecord: proxy('updateUtilityRecord'),
  payUtility: proxy('payUtility'),
  deleteUtilityRecord: proxy('deleteUtilityRecord'),
  getFurniture: proxy('getFurniture'),
  createFurniture: proxy('createFurniture'),
  updateFurniture: proxy('updateFurniture'),
  deleteFurniture: proxy('deleteFurniture'),
};
