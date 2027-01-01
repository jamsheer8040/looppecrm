<template>
  <UiModal
    :model-value="modelValue"
    @update:model-value="handleClose"
    :title="isEdit ? 'Edit User' : 'Invite User'"
    size="md"
  >
    <form id="user-form" @submit.prevent="handleSubmit" class="space-y-5">
      <!-- Full Name -->
      <UiInput
        id="user-name"
        label="Full Name"
        v-model="form.name"
        placeholder="John Doe"
        :error="errors.name"
        @blur="validateField('name')"
      />

            <!-- Avatar URL (Optional) -->
      <UiInput
        id="user-avatar"
        label="Avatar URL (Optional)"
        v-model="form.avatar"
        placeholder="https://example.com/avatar.png"
      />

      <!-- Avatar file upload -->
      <div class="mt-2">
        <label class="block text-sm font-medium mb-1">Upload Avatar Photo</label>
        <input
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          @change="handleAvatarFile"
          class="w-full text-sm border rounded-lg p-1"
        />
        <p class="mt-1 text-xs text-crm-muted">PNG, JPEG, GIF, or WebP. Maximum 2 MB.</p>
      </div>

      <!-- Email -->
      <UiInput
        id="user-email"
        label="Email Address"
        v-model="form.email"
        type="email"
        placeholder="john@example.com"
        :disabled="isEdit"
        :error="errors.email"
        @blur="validateField('email')"
      />

      <!-- External engineers: company, and a note on what they can see -->
      <div v-if="form.role === 'EXTERNAL_ENGINEER'" class="space-y-2" data-external-fields>
        <UiInput id="user-company" label="Company (subcontractor)" v-model="form.companyName" placeholder="e.g. Gulf Security Services LLC" />
        <p class="text-xs rounded-lg bg-amber-50 text-amber-800 p-3">External engineers can only see and work tickets of the AMC contracts they are attached to (Contract → Engineers with access). They see the site contact only, no prices, and no other part of the CRM. Access ends when the contract expires.</p>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <!-- Phone -->
        <UiInput
          id="user-phone"
          label="Phone Number"
          v-model="form.phone"
          placeholder="+1 234 567 8900"
        />

        <!-- Sales Target -->
        <UiInput
          id="user-target"
          :label="`Sales Target (${useCurrencyStore().codeFor(form.role === 'SUPER' ? 'all' : form.allowedBranchIds?.[0] || form.branchId)})`"
          type="number"
          v-model="form.target"
          placeholder="0.00"
        />
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <!-- Home Email -->
        <UiInput
          id="user-home-email"
          label="Home Country Email"
          type="email"
          v-model="form.homeEmail"
          placeholder="home@example.com"
        />

        <!-- Home Address -->
        <UiInput
          id="user-home-address"
          label="Home Country Address"
          v-model="form.homeAddress"
          placeholder="Full Address"
        />
      </div>

      <!-- Role -->
      <UiSelect
        id="user-role"
        label="Role"
        v-model="form.role"
        :options="roleOptions"
        :error="errors.role"
      />

      <!-- Branch selection -->
      <div v-if="form.role !== 'SUPER'" class="space-y-2">
        <label class="block text-sm font-medium text-crm-text-secondary">
          Allowed Branches Access
        </label>

        <div class="grid grid-cols-2 gap-2 p-3 bg-crm-raised/30 rounded-xl border border-crm-border">
          <label
            v-for="b in branchesStore.branches"
            :key="b.id"
            class="flex items-center gap-2 text-xs font-medium text-crm-text cursor-pointer hover:text-crm-accent"
          >
            <input
              type="checkbox"
              :value="b.id"
              v-model="form.allowedBranchIds"
              class="w-4 h-4 rounded border-crm-border text-crm-accent focus:ring-crm-accent"
            />
            <div class="flex items-center gap-1.5 truncate">
              <UiBranchBadge :code="b.code" :color="b.color" :name="b.name" size="xs" />
              <span class="truncate">{{ b.name }}</span>
            </div>
          </label>
        </div>
        <p v-if="errors.branchId" class="text-xs text-crm-danger">{{ errors.branchId }}</p>
      </div>

      <!-- Custom Privileges Accordion/Section -->
      <div v-if="form.role !== 'SUPER'" class="pt-2">
        <div class="border border-crm-border rounded-xl overflow-hidden bg-crm-raised/20">
          <button
            type="button"
            @click="showPrivileges = !showPrivileges"
            class="w-full px-4 py-3 bg-crm-raised/50 hover:bg-crm-raised flex items-center justify-between transition-colors border-b border-crm-border"
          >
            <div class="flex items-center gap-2">
              <Shield class="w-4 h-4 text-crm-accent" />
              <span class="text-xs font-bold text-crm-text">Custom User Privileges & Access Overrides</span>
              <span class="text-[10px] font-semibold text-crm-muted bg-white border border-crm-border px-2 py-0.5 rounded-full">
                {{ form.role }} Defaults Loaded
              </span>
            </div>
            <ChevronDown class="w-4 h-4 text-crm-muted transition-transform" :class="{ 'rotate-180': showPrivileges }" />
          </button>

          <div v-if="showPrivileges" class="p-4 bg-white space-y-4 max-h-96 overflow-y-auto scrollbar-thin">
            <div class="flex items-center justify-between text-xs pb-2 border-b border-crm-border">
              <p class="text-crm-muted italic text-[11px]">
                Preloaded from <strong>{{ form.role }}</strong> defaults. You can check/uncheck any individual action to customize access for this user.
              </p>
              <button
                type="button"
                @click="loadRoleDefaults"
                class="text-crm-accent hover:underline font-semibold shrink-0"
              >
                Reset to {{ form.role }} Defaults
              </button>
            </div>
            <SettingsPrivilegeMatrixEditor v-model="form.customPermissions" :role-name="form.role" />
          </div>
        </div>
      </div>


      <!-- Password Section (Create mode) -->
      <div v-if="!isEdit" class="relative">
        <label class="block text-sm font-medium text-crm-text-secondary mb-1">
          Temporary Password
        </label>
        <div class="relative">
          <input
            id="user-password"
            v-model="form.password"
            :type="showPassword ? 'text' : 'password'"
            placeholder="Min 8 chars, uppercase + number"
            class="w-full bg-white border rounded-lg py-2 px-3 pr-10 text-sm transition-all focus:ring-2 outline-none"
            :class="errors.password ? 'border-crm-danger focus:ring-crm-danger/10' : 'border-crm-border focus:border-crm-accent focus:ring-crm-accent/10'"
            @blur="validateField('password')"
          />
          <button
            type="button"
            class="absolute right-3 top-1/2 -translate-y-1/2 text-crm-muted hover:text-crm-text"
            @click="showPassword = !showPassword"
          >
            <component :is="showPassword ? EyeOff : Eye" class="w-4 h-4" />
          </button>
        </div>
        <p v-if="errors.password" class="mt-1 text-xs text-crm-danger ml-1">{{ errors.password }}</p>
      </div>

      <!-- Password Reset (Edit mode) -->
      <div v-if="isEdit" class="space-y-3">
        <!-- Is Active toggle -->
        <div class="flex items-center justify-between p-3 bg-crm-raised/50 rounded-xl border border-crm-border">
          <div>
            <p class="text-sm font-medium text-crm-text">Account Status</p>
            <p class="text-xs text-crm-muted">Toggle to activate or deactivate this user</p>
          </div>
          <label class="relative inline-flex items-center cursor-pointer">
            <input type="checkbox" v-model="form.isActive" class="sr-only peer" id="is-active-toggle" />
            <div class="w-11 h-6 bg-slate-200 peer-focus:ring-2 peer-focus:ring-crm-accent/30 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-crm-accent"></div>
          </label>
        </div>

        <!-- Reset Password toggle -->
        <div class="flex items-center gap-2 px-1">
          <input
            type="checkbox"
            id="reset-password-toggle"
            v-model="resetPassword"
            class="w-4 h-4 rounded border-crm-border text-crm-accent focus:ring-crm-accent"
          />
          <label for="reset-password-toggle" class="text-sm text-crm-text-secondary cursor-pointer">
            Reset password for this user
          </label>
        </div>

        <!-- New password field (when reset toggle is on) -->
        <div v-if="resetPassword" class="relative">
          <label class="block text-sm font-medium text-crm-text-secondary mb-1">New Password</label>
          <div class="relative">
            <input
              id="user-new-password"
              v-model="form.password"
              :type="showPassword ? 'text' : 'password'"
              placeholder="Min 8 chars, uppercase + number"
              class="w-full bg-white border rounded-lg py-2 px-3 pr-10 text-sm transition-all focus:ring-2 outline-none"
              :class="errors.password ? 'border-crm-danger focus:ring-crm-danger/10' : 'border-crm-border focus:border-crm-accent focus:ring-crm-accent/10'"
              @blur="validateField('password')"
            />
            <button
              type="button"
              class="absolute right-3 top-1/2 -translate-y-1/2 text-crm-muted hover:text-crm-text"
              @click="showPassword = !showPassword"
            >
              <component :is="showPassword ? EyeOff : Eye" class="w-4 h-4" />
            </button>
          </div>
          <p v-if="errors.password" class="mt-1 text-xs text-crm-danger ml-1">{{ errors.password }}</p>
        </div>
      </div>
    </form>

    <template #footer>
      <UiButton variant="ghost" @click="handleClose" :disabled="loading" id="user-form-cancel">
        Cancel
      </UiButton>
      <UiButton
        form="user-form"
        type="submit"
        :loading="loading"
        id="user-form-submit"
        @click="handleSubmit"
      >
        <template #leading><UserPlus class="w-4 h-4" /></template>
        {{ isEdit ? 'Save Changes' : 'Invite User' }}
      </UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { Eye, EyeOff, UserPlus, Shield, ChevronDown } from 'lucide-vue-next';

const props = defineProps({
  modelValue: Boolean,
  user: Object,
  branchId: String
});

const emit = defineEmits(['update:modelValue', 'success']);

const api = useApi();
const ui = useUiStore();
const auth = useAuthStore();
const privilegesStore = usePrivilegesStore();
const branchesStore = useBranchesStore();

const loading = ref(false);
const showPassword = ref(false);
const resetPassword = ref(false);
const showPrivileges = ref(false);
const isEdit = computed(() => !!props.user);

const form = ref({
  name: '',
  email: '',
  avatar: '',
  phone: '',
  target: 0,
  homeEmail: '',
  homeAddress: '',
  companyName: '',
  role: 'AGENT',
  password: '',
  isActive: true,
  branchId: '',
  allowedBranchIds: [],
  customPermissions: {}
});

const errors = ref({
  name: '',
  email: '',
  role: '',
  password: '',
  branchId: ''
});

const roleOptions = computed(() => {
  const options = [
    { label: 'Administrator', value: 'ADMIN' },
    { label: 'Manager', value: 'MANAGER' },
    { label: 'Engineer', value: 'ENGINEER' },
    { label: 'External Engineer (subcontractor)', value: 'EXTERNAL_ENGINEER' },
    { label: 'Agent', value: 'AGENT' }
  ];
  
  if (auth.user?.role === 'SUPER') {
    options.unshift({ label: 'Super Administrator', value: 'SUPER' });
  }
  
  return options;
});

onMounted(() => {
  branchesStore.fetchBranches();
  privilegesStore.fetchRolePermissions();
});

const loadRoleDefaults = async () => {
  if (form.value.role === 'SUPER') return;
  try {
    const roleMatrix = await privilegesStore.fetchRolePermissions();
    const defaults = privilegesStore.rolePermissions[form.value.role] || {};
    form.value.customPermissions = JSON.parse(JSON.stringify(defaults));
  } catch (e) {
    console.error('Failed to load role defaults:', e);
  }
};

watch(() => form.value.role, async (newRole) => {
  if (newRole && !props.user?.customPermissions) {
    await loadRoleDefaults();
  }
});

const PASSWORD_REGEX = /^(?=.*[A-Z])(?=.*\d).{8,}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateField = (field) => {
  errors.value[field] = '';
  if (field === 'name' && !form.value.name.trim()) {
    errors.value.name = 'Full name is required.';
  }
  if (field === 'email') {
    if (!form.value.email.trim()) errors.value.email = 'Email is required.';
    else if (!EMAIL_REGEX.test(form.value.email)) errors.value.email = 'Enter a valid email address.';
  }
  if (field === 'role' && !form.value.role) {
    errors.value.role = 'Please select a role.';
  }
  if (field === 'branchId') {
    if (form.value.role !== 'SUPER' && form.value.allowedBranchIds.length === 0) {
      errors.value.branchId = 'Select at least one allowed branch.';
    }
  }
  if (field === 'password') {
    const needsPassword = !isEdit.value || resetPassword.value;
    if (needsPassword && !form.value.password) {
      errors.value.password = 'Password is required.';
    } else if (needsPassword && !PASSWORD_REGEX.test(form.value.password)) {
      errors.value.password = 'Min 8 chars, must contain uppercase letter and number.';
    }
  }
};

const validateAll = () => {
  ['name', 'email', 'role', 'password', 'branchId'].forEach(f => validateField(f));
  return !Object.values(errors.value).some(Boolean);
};

const populateForm = async () => {
  if (props.user) {
    const allowed = Array.isArray(props.user.allowedBranches) 
      ? props.user.allowedBranches.map(ub => ub.branchId || ub.id || ub)
      : (props.user.branchId ? [props.user.branchId] : []);

    let userPerms = {};
    if (props.user.customPermissions) {
      try {
        userPerms = typeof props.user.customPermissions === 'string' 
          ? JSON.parse(props.user.customPermissions) 
          : props.user.customPermissions;
      } catch (e) {}
    }

    form.value = {
      name: props.user.name || '',
      email: props.user.email || '',
      avatar: props.user.avatar || '',
      phone: props.user.phone || '',
      target: props.user.target || 0,
      homeEmail: props.user.homeEmail || '',
      homeAddress: props.user.homeAddress || '',
      companyName: props.user.companyName || '',
      role: props.user.role || 'AGENT',
      password: '',
      isActive: props.user.isActive ?? true,
      branchId: props.user.branchId || '',
      allowedBranchIds: allowed,
      customPermissions: userPerms
    };
    
    if (!Object.keys(userPerms).length) {
      await loadRoleDefaults();
    }
  } else {
    const defaultAllowed = props.branchId ? [props.branchId] : (branchesStore.branches[0] ? [branchesStore.branches[0].id] : []);
    form.value = { 
      name: '', 
      email: '', 
      avatar: '',
      phone: '',
      target: 0,
      homeEmail: '',
      homeAddress: '',
      role: 'AGENT', 
      password: '', 
      isActive: true,
      branchId: props.branchId || '',
      allowedBranchIds: defaultAllowed,
      customPermissions: {}
    };


    
    await loadRoleDefaults();
  }
};

  // Upload avatar file and set URL on the form
  const handleAvatarFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('avatar', file);
    try {
      const userId = props.user?.id;
      if (!userId) {
        ui.addToast({ type: 'warning', message: 'Avatar upload is only available when editing an existing user.' });
        return;
      }
      const res = await api.put(`/users/${userId}/avatar`, fd);
      form.value.avatar = res.avatar || '';
      ui.addToast({ type: 'success', message: 'Avatar uploaded successfully' });
    } catch (err) {
      ui.addToast({ type: 'danger', message: err?.message || 'Failed to upload avatar' });
    }
  };

  watch(() => props.modelValue, async (val) => {
  if (val) {
    resetPassword.value = false;
    showPassword.value = false;
    showPrivileges.value = false;
    errors.value = { name: '', email: '', role: '', password: '', branchId: '' };
    await populateForm();
  }
});

watch(() => props.user, async (newVal) => {
  if (props.modelValue) {
    await populateForm();
  }
}, { deep: true });

const handleClose = () => emit('update:modelValue', false);

const handleSubmit = async () => {
  if (!validateAll()) return;
  loading.value = true;
  try {
    const selectedBranchId = form.value.role === 'SUPER' ? null : (form.value.allowedBranchIds[0] || props.branchId);
    if (isEdit.value) {
      const payload = {
        name: form.value.name,
        avatar: form.value.avatar || null,
        phone: form.value.phone || null,
        target: form.value.target || 0,
        homeEmail: form.value.homeEmail || null,
        homeAddress: form.value.homeAddress || null,
        companyName: form.value.role === 'EXTERNAL_ENGINEER' ? (form.value.companyName || null) : null,
        role: form.value.role,
        isActive: form.value.isActive,
        branchId: selectedBranchId,
        allowedBranchIds: form.value.allowedBranchIds,
        customPermissions: form.value.customPermissions
      };
      if (resetPassword.value && form.value.password) {
        payload.password = form.value.password;
      }
      await api.put(`/users/${props.user.id}`, payload);
      ui.addToast({ type: 'success', message: 'User updated successfully' });
    } else {
      await api.post('/auth/register', {
        name: form.value.name,
        email: form.value.email,
        role: form.value.role,
        ...(form.value.role === 'EXTERNAL_ENGINEER' && form.value.companyName ? { companyName: form.value.companyName } : {}),
        password: form.value.password,
        branchId: selectedBranchId,
        allowedBranchIds: form.value.allowedBranchIds,
        customPermissions: form.value.customPermissions
      });
      ui.addToast({ type: 'success', message: 'User invited successfully' });
    }
    emit('success');
    handleClose();
  } catch (err) {

    const msg = err?.data?.message || err?.message || 'Failed to save user';
    ui.addToast({ type: 'danger', message: msg });
  } finally {
    loading.value = false;
  }
};

</script>
