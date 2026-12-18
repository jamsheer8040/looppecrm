import { defineStore } from 'pinia';

export interface Product {
  id: string;
  name: string;
  description?: string;
  sku?: string;
  unitPrice: number;
  unitCost: number;
  category?: string;
  isActive: boolean;
  [key: string]: any;
}

export const useProductsStore = defineStore('products', () => {
  const api = useApi();
  
  const products = ref<Product[]>([]);
  const loading = ref(false);
  const total = ref(0);

  const fetchProducts = async (params: any = {}) => {
    loading.value = true;
    try {
      const response = await api.get('/products', params);
      // useApi now always unwraps { data }
      products.value = response.data || response || [];
      total.value = response.pagination?.total || products.value.length;
    } finally {
      loading.value = false;
    }
  };

  const createProduct = async (data: any) => {
    return await api.post('/products', data);
  };

  const updateProduct = async (id: string, data: any) => {
    return await api.put(`/products/${id}`, data);
  };

  const deleteProduct = async (id: string) => {
    return await api.del(`/products/${id}`);
  };

  return {
    products,
    loading,
    total,
    fetchProducts,
    createProduct,
    updateProduct,
    deleteProduct
  };
});
