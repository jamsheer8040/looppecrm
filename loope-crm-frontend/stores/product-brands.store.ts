import { defineStore } from 'pinia';

export const useProductBrandsStore = defineStore('product-brands', () => {
  const api = useApi();
  
  const brands = ref([]);
  const loading = ref(false);

  const fetchBrands = async () => {
    loading.value = true;
    try {
      const response = await api.get('/product-brands');
      brands.value = response.data || response || [];
    } catch (err) {
      console.error('Fetch Brands Error:', err);
    } finally {
      loading.value = false;
    }
  };

  const createBrand = async (name: string) => {
    try {
      await api.post('/product-brands', { name });
      await fetchBrands();
    } catch (err: any) {
      throw err;
    }
  };

  const updateBrand = async (id: string, name: string) => {
    try {
      await api.put(`/product-brands/${id}`, { name });
      await fetchBrands();
    } catch (err: any) {
      throw err;
    }
  };

  const deleteBrand = async (id: string) => {
    try {
      await api.del(`/product-brands/${id}`);
      await fetchBrands();
    } catch (err: any) {
      throw err;
    }
  };

  return {
    brands,
    loading,
    fetchBrands,
    createBrand,
    updateBrand,
    deleteBrand
  };
});
