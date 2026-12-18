import { defineStore } from 'pinia';

export interface ProductCategory {
  id: string;
  name: string;
  createdAt?: string;
  updatedAt?: string;
}

export const useProductCategoriesStore = defineStore('productCategories', () => {
  const api = useApi();
  
  const categories = ref<ProductCategory[]>([]);
  const loading = ref(false);

  const fetchCategories = async () => {
    loading.value = true;
    try {
      const response = await api.get('/product-categories');
      categories.value = response || [];
    } finally {
      loading.value = false;
    }
  };

  const createCategory = async (name: string) => {
    const res = await api.post('/product-categories', { name });
    await fetchCategories();
    return res;
  };

  const updateCategory = async (id: string, name: string) => {
    const res = await api.put(`/product-categories/${id}`, { name });
    await fetchCategories();
    return res;
  };

  const deleteCategory = async (id: string) => {
    const res = await api.delete(`/product-categories/${id}`);
    await fetchCategories();
    return res;
  };

  return {
    categories,
    loading,
    fetchCategories,
    createCategory,
    updateCategory,
    deleteCategory
  };
});
