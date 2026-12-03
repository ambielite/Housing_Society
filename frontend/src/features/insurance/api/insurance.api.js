import api from '../../../lib/axios';
const unwrap = (response) => response.data.data;
export const listPartners = (params = {}) => api.get('/insurance/admin/partners',{params}).then(unwrap);
export const savePartner = (id,payload) => id ? api.patch(`/insurance/admin/partners/${id}`,payload).then(unwrap) : api.post('/insurance/admin/partners',payload).then(unwrap);
export const listOffers = (params = {}) => api.get('/insurance/admin/offers',{params}).then(unwrap);
export const createOffer = (payload) => api.post('/insurance/admin/offers',payload).then(unwrap);
export const updateOfferStatus = (id,status) => api.patch(`/insurance/admin/offers/${id}/status`,{status}).then(unwrap);
