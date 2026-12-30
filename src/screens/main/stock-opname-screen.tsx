import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Alert,
  Modal,
  ToastAndroid,
  TouchableOpacity,
  TextInput,
  Keyboard,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { memo, useCallback } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cn } from '../../lib/utils';
import { useFetch, useFetchWithParams } from '../../hooks/use-fetch';
import { dateFormatted } from '../../utils/helpers';
import {
  Save,
  Trash2,
  Edit2,
  X,
  Search,
  Eye,
  Filter,
  CheckCircle,
  Unlock,
  RotateCcw,
  ArrowLeft,
  ChevronDown,
  Calendar,
  FileText,
  Cloud,
  RefreshCw,
  ArrowDown,
  FileWarning,
} from 'lucide-react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Input } from '../../components/ui/input';
import { Button } from '../../components/ui/button';
import { DatePicker } from '../../components/ui/date-picker';
import { Loading } from '../../components/ui/loading';
import moment from 'moment';
import uuid from 'react-native-uuid';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useConnection } from '../../hooks/use-connection';
import { useThemeColor } from '../../lib/colors';
import { useAuth } from '../../hooks/use-auth';
import { useDebounce } from '../../hooks/use-debounce';
import { useOffline } from '../../hooks/use-offline';
import { usePermissions } from '../../hooks/use-permissions';

// Types
type RootStackParamList = {
  StockOpnameDetail: { invoice: string | number };
  StockOpnameList: undefined;
};

type StockOpnameScreenRouteProp = RouteProp<
  RootStackParamList,
  'StockOpnameDetail'
>;

interface Product {
  id: string;
  name: string;
  Unit: string;
  Unit2?: string;
  Unit3?: string;
  Unit4?: string;
  Rat1: number;
  Rat2: number;
  Rat3: number;
  Rat4: number;
  stock?: string | number;
  source?: string;
}

interface InvoiceItem {
  id: string;
  product_id: string;
  product_name?: string;
  qty1: number;
  qty2: number;
  qty3: number;
  qty4: number;
  unit1?: string;
  unit2?: string;
  unit3?: string;
  unit4?: string;
  ratio1?: number;
  ratio2?: number;
  ratio3?: number;
  ratio4?: number;
  sys_stock?: string | number;
  hide?: boolean;
  source?: string;
}

const ProductQuantityForm = memo(
  ({
    selectedProduct,
    isEdit,
    initialQty,
    isOffline,
    formatSplitStock,
    resetForm,
    onAdd,
    onUpdate,
    setIsDirty,
    qtyInputRef,
    colors,
    t,
    canViewSystemStock,
  }: any) => {
    const [currentQty, setCurrentQty] = useState(initialQty);

    useEffect(() => {
      setCurrentQty(initialQty);
    }, [initialQty, selectedProduct.id, isEdit]);

    return (
      <View className="bg-card border-b border-border shadow-2xl p-5 z-40">
        <View className="flex-row items-center justify-between mb-5">
          <View className="flex-1 mr-4">
            <Text className="font-black text-primary text-lg" numberOfLines={2}>
              {selectedProduct.name}
            </Text>
            <View className="flex-row items-center mt-1">
              <View className="bg-primary/10 px-2 py-0.5 rounded-md mr-2">
                <Text className="text-[9px] font-black text-primary uppercase">
                  {isEdit ? t('element.editing') : t('element.adding')}
                </Text>
              </View>
              {canViewSystemStock && (
                <Text className="text-xs text-muted-foreground">
                  {t('element.stock')}:{' '}
                  {isOffline
                    ? '--'
                    : formatSplitStock(
                        Number(selectedProduct.stock || 0),
                        selectedProduct,
                      )}
                </Text>
              )}
            </View>
          </View>
          <TouchableOpacity
            onPress={resetForm}
            className="p-2 bg-secondary/10 rounded-full"
          >
            <X size={20} color={colors.mutedForeground} />
          </TouchableOpacity>
        </View>

        <View className="flex-row flex-wrap gap-3 mb-6">
          {[1, 2, 3, 4].map(num => {
            const unit =
              selectedProduct[`Unit${num === 1 ? '' : num}` as keyof Product];
            if (!unit && num > 1) return null;
            return (
              <View key={num} className="flex-1 min-w-[75px]">
                <Text className="text-[10px] font-black text-muted-foreground uppercase mb-1.5 ml-1 tracking-tighter">
                  {String(unit)}
                </Text>
                <Input
                  ref={num === 1 ? qtyInputRef : undefined}
                  keyboardType="numeric"
                  selectTextOnFocus
                  value={
                    currentQty[`qty${num}` as keyof typeof currentQty] === 0
                      ? ''
                      : currentQty[
                          `qty${num}` as keyof typeof currentQty
                        ].toString()
                  }
                  onChangeText={v => {
                    const cleaned = v.replace(/[^0-9]/g, '');
                    setCurrentQty({
                      ...currentQty,
                      [`qty${num}`]: Number(cleaned) || 0,
                    });
                    setIsDirty(true);
                  }}
                  placeholder="0"
                  className="h-16 text-center font-black text-xl rounded-2xl bg-muted/30 border-input"
                />
              </View>
            );
          })}
        </View>

        <Button
          label={isEdit ? t('element.updateItem') : t('element.addItemToList')}
          onPress={() => (isEdit ? onUpdate(currentQty) : onAdd(currentQty))}
          className="w-full h-14 rounded-2xl shadow-lg shadow-primary/30"
          labelClasses="font-black uppercase tracking-widest"
        />
      </View>
    );
  },
);

const InvoiceItemRow = memo(
  ({
    item,
    index,
    status,
    showSystemStock,
    onEdit,
    onDelete,
    onShowDetail,
    onRefreshItem,
    isRefreshing,
    getProductSource,
    getDifference,
    getSystemStock,
    calculateTotal,
    formatSplitStock,
    colors,
    t,
  }: any) => {
    const source = item.source || getProductSource(item.product_id);
    const diffValue = getDifference(item);
    const sysValue =
      item.sys_stock !== undefined
        ? Number(item.sys_stock)
        : getSystemStock(item.product_id, item.source || source);
    const totalPhys = calculateTotal(item);

    const prodInfo = {
      id: item.product_id,
      name: item.product_name || 'Unknown',
      Unit: item.unit1 || '',
      Unit2: item.unit2,
      Unit3: item.unit3,
      Unit4: item.unit4,
      Rat1: item.ratio1 || 1,
      Rat2: item.ratio2 || 1,
      Rat3: item.ratio3 || 1,
      Rat4: item.ratio4 || 1,
    };

    const handleRefresh = () => {
      if (onRefreshItem) onRefreshItem(item.product_id, item.source || source);
    };

    return (
      <View className="mb-2 bg-card rounded-2xl border border-border/60 shadow-sm overflow-hidden">
        <View className="flex-row p-3 items-center">
          <View className="bg-secondary/40 h-8 w-8 rounded-xl items-center justify-center mr-2.5">
            <Text className="font-black text-muted-foreground text-[10px]">
              {index + 1}
            </Text>
          </View>
          <View className="flex-1">
            <TouchableOpacity onPress={() => onShowDetail(prodInfo)}>
              <View className="flex-row items-center flex-wrap gap-1.5">
                <Text
                  className="font-bold text-foreground text-[13px] leading-tight"
                  numberOfLines={2}
                >
                  {item.product_name}
                </Text>
                {source && (
                  <View
                    className={cn(
                      'px-1.5 py-0.5 rounded-md',
                      source === 'PKP' ? 'bg-yellow-500/10' : 'bg-blue-500/10',
                    )}
                  >
                    <Text
                      className={cn(
                        'text-[8px] font-black uppercase',
                        source === 'PKP' ? 'text-yellow-600' : 'text-blue-600',
                      )}
                    >
                      {source}
                    </Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          </View>
            <View className="flex-row gap-1.5">
              <TouchableOpacity
                onPress={handleRefresh}
                disabled={isRefreshing}
                className={cn(
                  'p-2.5 bg-green-500/10 rounded-xl',
                  isRefreshing && 'opacity-50',
                )}
              >
                <RotateCcw
                  size={14}
                  color="#10b981"
                  className={cn(isRefreshing && 'animate-spin')}
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => onEdit(item)}
                className="p-2.5 bg-blue-500/10 rounded-xl"
              >
                <Edit2 size={14} color="#3b82f6" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => onDelete(item.id)}
                className="p-2.5 bg-red-500/10 rounded-xl"
              >
                <Trash2 size={14} color="#ef4444" />
              </TouchableOpacity>
            </View>
        </View>

        <View className="flex-row bg-secondary/5 px-2 py-2 border-t border-border/30">
          <View className="flex-1 items-center">
            <Text className="text-[8px] font-black text-muted-foreground uppercase opacity-60 mb-0.5">
              {t('warehouse.stockOpname.physical')}
            </Text>
            <Text className="text-[11px] font-black text-foreground">
              {formatSplitStock(totalPhys, prodInfo)}
            </Text>
          </View>
          {showSystemStock && (
            <>
              <View className="flex-1 px-1 border-l border-border/30 items-center">
                <Text className="text-[8px] font-black text-muted-foreground uppercase opacity-60 mb-0.5">
                  {t('warehouse.stockOpname.system')}
                </Text>
                <Text className="text-[11px] font-bold text-muted-foreground/80">
                  {formatSplitStock(sysValue, prodInfo)}
                </Text>
              </View>
              <View className="flex-1 pl-1 border-l border-border/30 items-center">
                <Text className="text-[8px] font-black text-muted-foreground uppercase opacity-60 mb-0.5">
                  {t('warehouse.stockOpname.difference')}
                </Text>
                <Text
                  className={cn(
                    'text-[11px] font-black',
                    diffValue < 0 ? 'text-red-500' : 'text-green-500',
                  )}
                >
                  {diffValue > 0 ? '+' : ''}
                  {formatSplitStock(diffValue, prodInfo)}
                </Text>
              </View>
            </>
          )}
        </View>
      </View>
    );
  },
);

export function StockOpnameScreen() {
  const navigation = useNavigation<any>();
  const colors = useThemeColor();
  const route = useRoute<StockOpnameScreenRouteProp>();
  const _invoice = route.params?.invoice || 0;

  const { apiClient } = useConnection();
  const { state } = useAuth();
  const { t } = useTranslation();
  const { isOffline, addToQueue, queue, processQueue, isSyncing } =
    useOffline();

  const [date, setDate] = useState(new Date());
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState(0); // 0: Open/Draft, 1: Approved
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Edit State
  const [isEdit, setIsEdit] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [initialQty, setInitialQty] = useState({
    qty1: 0,
    qty2: 0,
    qty3: 0,
    qty4: 0,
  });

  // Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);
  const debouncedProductSearch = useDebounce(productSearch, 300);

  // Stock details modal
  const [showStockDetail, setShowStockDetail] = useState(false);
  const [stockDetailProduct, setStockDetailProduct] = useState<Product | null>(
    null,
  );
  const [refreshWarehouse, setRefreshWarehouse] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Filter Features
  const [hideEmpty, setHideEmpty] = useState(false);
  const [showSystemStock, setShowSystemStock] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [showDateModal, setShowDateModal] = useState(false);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<{
    acc_loc: number | null;
    location_name: string;
  }>({ acc_loc: null, location_name: '' });
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [cachedProducts, setCachedProducts] = useState<Product[]>([]);
  const [stock, setStock] = useState<any[]>([]);
  const [syncProgress, setSyncProgress] = useState(0);

  const { hasPermission } = usePermissions();
  const canViewSystemStock = hasPermission('STOCK_OPNAME_VIEW_SYSTEM_STOCK');

  useEffect(() => {
    if (!canViewSystemStock) {
      setShowSystemStock(false);
      setHideEmpty(false);
    }
  }, [canViewSystemStock]);

  const qtyInputRef = useRef<TextInput>(null);
  const scrollViewRef = useRef<FlatList>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [isRefreshingSystem, setIsRefreshingSystem] = useState<string | null>(
    null,
  );
  const itemsCountRef = useRef(items.length);

  // Prevent back if unsaved changes
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e: any) => {
      if (!isDirty) {
        return;
      }

      e.preventDefault();

      Alert.alert(
        t('alert.unsavedChanges.title'),
        t('alert.unsavedChanges.content'),
        [
          {
            text: t('alert.unsavedChanges.no'),
            style: 'cancel',
            onPress: () => {},
          },
          {
            text: t('alert.unsavedChanges.yes'),
            style: 'destructive',
            onPress: () => navigation.dispatch(e.data.action),
          },
        ],
      );
    });

    return unsubscribe;
  }, [navigation, isDirty, status, t]);

  // Load product cache for offline capability
  const loadCache = async () => {
    try {
      const cached = await AsyncStorage.getItem('products_full_cache');
      if (cached) {
        const parsed = JSON.parse(cached);
        setCachedProducts(
          parsed.map((p: any) => ({
            id: p.id || p.PKey,
            name: p.Name || p.name,
            Unit: p.unit1 || p.Unit,
            Unit2: p.unit2 || p.Unit2,
            Unit3: p.unit3 || p.Unit3,
            Unit4: p.unit4 || p.Unit4,
            Rat1: p.ratio1 || p.Rat1 || 1,
            Rat2: p.ratio2 || p.Rat2 || 1,
            Rat3: p.ratio3 || p.Rat3 || 1,
            Rat4: p.ratio4 || p.Rat4 || 1,
            stock: p.Stock || p.stock || 0,
            source: p.Source || p.source || 'NON',
          })),
        );
      }

      // Load stock system cache
      const cachedStock = await AsyncStorage.getItem('stock_system_cache');
      if (cachedStock) {
        setStock(JSON.parse(cachedStock));
      }
    } catch (err) {
      console.error('Failed to load product cache', err);
    }
  };

  useEffect(() => {
    loadCache();
  }, []);

  // Robust Sync Mechanism
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const syncAllProducts = async (force = true) => {
    if (isOffline) {
      if (force)
        Alert.alert(t('element.error'), t('element.mustConnectInternet'));
      return;
    }

    try {
      setIsSyncingAll(true);
      setSyncProgress(0.05);

      // 1. Sync Stock System first as it is fast
      const stockRes = await apiClient.get('/api/bridge/stock_system', {
        params: selectedLocation.location_name
          ? { location_name: selectedLocation.location_name }
          : {},
      });
      if (stockRes.data) {
        setStock(stockRes.data);
        await AsyncStorage.setItem(
          'stock_system_cache',
          JSON.stringify(stockRes.data),
        );
        setSyncProgress(0.1);
      }

      // 2. Sync All Products
      let currentPage = 1;
      let allProducts: any[] = [];
      let hasMoreData = true;

      while (hasMoreData) {
        const response = await apiClient.get('/api/bridge/product_stock_list', {
          params: {
            search: '',
            page: currentPage,
            limit: 100,
            ...(selectedLocation.location_name
              ? { location_name: selectedLocation.location_name }
              : {}),
          },
        });

        const data = response.data;
        const pageData = Array.isArray(data) ? data : data?.data;
        const totalPages =
          data?.last_page || Math.ceil((data?.total || 1000) / 100);

        if (Array.isArray(pageData) && pageData.length > 0) {
          allProducts = [...allProducts, ...pageData];
          currentPage++;
          hasMoreData = pageData.length === 100;

          // Update progress (from 0.1 to 0.9)
          const progress = 0.1 + Math.min(currentPage / totalPages, 1) * 0.8;
          setSyncProgress(progress);
        } else {
          hasMoreData = false;
        }
      }

      const mapped = allProducts.map((p: any) => ({
        id: p.id || p.PKey,
        name: p.Name,
        Unit: p.unit1,
        Unit2: p.unit2,
        Unit3: p.unit3,
        Unit4: p.unit4,
        Rat1: p.ratio1 || 1,
        Rat2: p.ratio2 || 1,
        Rat3: p.ratio3 || 1,
        Rat4: p.ratio4 || 1,
        stock: p.Stock || 0,
        source: p.Source || 'NON',
      }));

      setCachedProducts(mapped);
      await AsyncStorage.setItem(
        'products_full_cache',
        JSON.stringify(allProducts),
      );
      await AsyncStorage.setItem(
        'products_last_sync',
        new Date().toDateString(),
      );
      setSyncProgress(1);

      if (force && mapped.length > 0) {
        Alert.alert(
          t('element.success'),
          t('warehouse.stockOpname.savedToCache', { count: mapped.length }),
        );
      }
    } catch (e) {
      console.error('Sync failed', e);
      if (force)
        Alert.alert(t('element.error'), t('warehouse.stockOpname.syncFailed'));
    } finally {
      setTimeout(() => {
        setIsSyncingAll(false);
        setSyncProgress(0);
      }, 500);
    }
  };

  const hasCheckedSync = useRef(false);

  // Background sync once per day
  useEffect(() => {
    const checkAndSync = async () => {
      if (isOffline || hasCheckedSync.current) return;
      hasCheckedSync.current = true;

      try {
        const lastSync = await AsyncStorage.getItem('products_last_sync');
        const today = new Date().toDateString();

        if (lastSync !== today) {
          syncAllProducts(false);
        }
      } catch (e) {
        console.error('Failed to check sync status', e);
      }
    };

    checkAndSync();
  }, [isOffline]);

  // Helper: Format Split Stock
  const formatSplitStock = useCallback(
    (total: number, p: Product | Partial<Product> | undefined) => {
      if (!p) return '0';
      const rat1 = p.Rat1 || 1;
      const rat2 = p.Rat2 || 1;
      const rat3 = p.Rat3 || 1;
      const rat4 = p.Rat4 || 1;

      const q1 = Math.trunc(total / rat1);
      const r1 = total % rat1;
      const q2 = Math.trunc(r1 / rat2);
      const r2 = r1 % rat2;
      const q3 = Math.trunc(r2 / rat3);
      const r3 = r2 % rat3;
      const q4 = Math.trunc(r3 / rat4);

      let parts = [];
      if (q1 !== 0 || (!p.Unit2 && !p.Unit3 && !p.Unit4))
        parts.push(`${q1} ${p.Unit}`);
      if (p.Unit2 && q2 !== 0) parts.push(`${q2} ${p.Unit2}`);
      if (p.Unit3 && q3 !== 0) parts.push(`${q3} ${p.Unit3}`);
      if (p.Unit4 && q4 !== 0) parts.push(`${q4} ${p.Unit4}`);

      return parts.length > 0 ? parts.join(' ') : `0 ${p.Unit}`;
    },
    [],
  );

  // Auto-focus quantity input when product is selected
  useEffect(() => {
    if (selectedProduct) {
      setTimeout(() => {
        qtyInputRef.current?.focus();
      }, 150);
    }
  }, [selectedProduct]);

  // Load Data via API
  const {
    data: fetchInvoice,
    isLoading: invoiceLoading,
    refetch: refetchInvoice,
  } = useFetchWithParams(
    '/api/stock_opname/show',
    { params: { invoice: _invoice } },
    _invoice.toString(),
  );

  const {
    data: stockByWarehouse,
    isLoading: warehouseLoading,
    refetch: refetchWarehouseData,
  } = useFetchWithParams(
    '/api/bridge/stock_system_by_warehouse',
    { params: { product_id: stockDetailProduct?.id } },
    stockDetailProduct?.id || '',
    refreshWarehouse,
  );

  // Sync products list from cache for a truly instant experience
  const products = useMemo(() => {
    const lowerQuery = debouncedProductSearch.toLowerCase().trim();
    if (!lowerQuery) {
      return cachedProducts.slice(0, 50);
    }

    return cachedProducts
      .filter(p => (p.name || '').toLowerCase().includes(lowerQuery))
      .slice(0, 50);
  }, [debouncedProductSearch, cachedProducts]);

  // Load warehouses list (online + AsyncStorage cache)
  useEffect(() => {
    AsyncStorage.getItem('warehouses_cache')
      .then(cached => {
        if (cached) setWarehouses(JSON.parse(cached));
      })
      .catch(() => {});

    if (!isOffline) {
      apiClient
        .get('/api/price_stock/warehouses')
        .then(res => {
          const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
          setWarehouses(list);
          AsyncStorage.setItem('warehouses_cache', JSON.stringify(list)).catch(() => {});
        })
        .catch(() => {});
    }
  }, [apiClient, isOffline]);

  // Initialize Invoice Data
  useEffect(() => {
    if (_invoice && fetchInvoice?.invoice) {
      setDate(new Date(fetchInvoice.invoice.date));
      setNotes(fetchInvoice.invoice.notes || '');
      setStatus(fetchInvoice.invoice.status || 0);
      setSelectedLocation({
        acc_loc: fetchInvoice.invoice.acc_loc ?? null,
        location_name: fetchInvoice.invoice.location_name || '',
      });
      setItems(fetchInvoice.invoiceItems || []);
      setIsDirty(false);
    }
  }, [fetchInvoice, _invoice]);

  const handleSave = async () => {
    if (isSaving) return;
    try {
      setIsSaving(true);
      const payload = {
        invoice: {
          date: dateFormatted(date),
          notes,
          acc_loc: selectedLocation.acc_loc,
          location_name: selectedLocation.location_name || null,
          user_id: state.user?.id,
        },
        invoiceItems: items.map(item => ({
          ...item,
          sys_stock:
            item.sys_stock !== undefined
              ? item.sys_stock
              : (stock?.find((s: any) => s.PKey === item.product_id)?.Stock ??
                0),
          source: item.source || 'NON',
        })),
      };

      if (isOffline) {
        await addToQueue(
          _invoice
            ? `/api/stock_opname/${_invoice}`
            : '/api/stock_opname/create',
          _invoice ? 'PUT' : 'POST',
          payload,
          {},
          _invoice
            ? t('warehouse.stockOpname.updateSo', { invoice: _invoice })
            : t('warehouse.stockOpname.createSo'),
        );
        ToastAndroid.show(t('element.savedOffline'), ToastAndroid.SHORT);
        setIsDirty(false);
        return;
      }

      let response;
      if (_invoice) {
        response = await apiClient.put(
          `/api/stock_opname/${_invoice}`,
          payload,
        );
      } else {
        response = await apiClient.post('/api/stock_opname/create', payload);
      }

      if (response.data.status === 200) {
        ToastAndroid.show(
          t('warehouse.stockOpname.savedSuccess'),
          ToastAndroid.SHORT,
        );
        setIsDirty(false);
        if (!_invoice && response.data.invoice) {
          navigation.setParams({ invoice: response.data.invoice });
        } else {
          refetchInvoice();
        }
      } else {
        ToastAndroid.show(
          response.data.message || t('warehouse.stockOpname.errorSaving'),
          ToastAndroid.SHORT,
        );
      }
    } catch (e: any) {
      ToastAndroid.show(
        e.message || t('error.serverNotAvailable'),
        ToastAndroid.SHORT,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const addItem = (qty: typeof initialQty) => {
    if (!selectedProduct) return;

    const existingIndex = items.findIndex(
      i => i.product_id === selectedProduct.id,
    );
    if (existingIndex >= 0) {
      ToastAndroid.show(
        `${t('warehouse.stockOpname.itemAlreadyAdded')} ${existingIndex + 1}`,
        ToastAndroid.SHORT,
      );
      return;
    }

    const newItem: InvoiceItem = {
      id: uuid.v4().toString(),
      product_id: selectedProduct.id,
      product_name: selectedProduct.name,
      qty1: qty.qty1,
      qty2: qty.qty2,
      qty3: qty.qty3,
      qty4: qty.qty4,
      unit1: selectedProduct.Unit,
      unit2: selectedProduct.Unit2,
      unit3: selectedProduct.Unit3,
      unit4: selectedProduct.Unit4,
      ratio1: selectedProduct.Rat1,
      ratio2: selectedProduct.Rat2,
      ratio3: selectedProduct.Rat3,
      ratio4: selectedProduct.Rat4,
      source: selectedProduct.source || 'NON',
    };

    setItems([...items, newItem]);
    setIsDirty(true);
    resetForm();

    // Force scroll after render
    setTimeout(scrollToBottom, 400);
    Keyboard.dismiss();
  };

  const updateItem = (qty: typeof initialQty) => {
    if (!editingId || !selectedProduct) return;

    setItems(
      items.map(item =>
        item.id === editingId
          ? {
              ...item,
              qty1: qty.qty1,
              qty2: qty.qty2,
              qty3: qty.qty3,
              qty4: qty.qty4,
            }
          : item,
      ),
    );

    setIsDirty(true);
    resetForm();
    setIsEdit(false);
    setEditingId(null);
    Keyboard.dismiss();
  };

  const deleteItem = (id: string) => {
    Alert.alert(t('alert.deleteItem.title'), t('alert.deleteItem.content'), [
      { text: t('alert.deleteItem.no'), style: 'cancel' },
      {
        text: t('alert.deleteItem.yes'),
        style: 'destructive',
        onPress: () => {
          setItems(items.filter(i => i.id !== id));
          setIsDirty(true);
        },
      },
    ]);
  };

  const startEdit = (item: InvoiceItem) => {
    const prod = products.find(p => p.id === item.product_id) || {
      id: item.product_id,
      name: item.product_name || 'Unknown',
      Unit: item.unit1 || t('element.unit'),
      Unit2: item.unit2,
      Unit3: item.unit3,
      Unit4: item.unit4,
      Rat1: item.ratio1 || 1,
      Rat2: item.ratio2 || 1,
      Rat3: item.ratio3 || 1,
      Rat4: item.ratio4 || 1,
      source: item.source || 'NON',
    };

    setSelectedProduct(prod as Product);
    setInitialQty({
      qty1: item.qty1,
      qty2: item.qty2,
      qty3: item.qty3,
      qty4: item.qty4,
    });
    setEditingId(item.id);
    setIsEdit(true);
    scrollViewRef.current?.scrollToOffset({ offset: 0, animated: true });
    setShowScrollToBottom(true);
  };

  const handleRefreshItem = async (productId: string, source?: string) => {
    if (isOffline) {
      Alert.alert(t('element.error'), t('element.mustConnectInternet'));
      return;
    }

    try {
      setIsRefreshingSystem(productId);
      const response = await apiClient.get(`api/bridge/product_stock`, {
        params: {
          product_id: productId,
          source: source,
          ...(selectedLocation.location_name
            ? { location_name: selectedLocation.location_name }
            : {}),
        },
      });

      const detail =
        response.data.find((d: any) => !source || d.Source === source) ||
        response.data[0];
      if (detail) {
        setItems(prev =>
          prev.map(item =>
            item.product_id === productId && (!source || item.source === source)
              ? ({
                  ...item,
                  sys_stock: Number(detail.Stock),
                  source: item.source || detail.Source,
                  ratio1: detail.ratio1 ?? item.ratio1,
                  ratio2: detail.ratio2 ?? item.ratio2,
                  ratio3: detail.ratio3 ?? item.ratio3,
                  ratio4: detail.ratio4 ?? item.ratio4,
                  unit1: detail.unit1 ?? item.unit1,
                  unit2: detail.unit2 ?? item.unit2,
                  unit3: detail.unit3 ?? item.unit3,
                  unit4: detail.unit4 ?? item.unit4,
                } as InvoiceItem)
              : item,
          ),
        );
        setIsDirty(true);
        ToastAndroid.show(
          t('warehouse.stockOpname.stockRefreshed'),
          ToastAndroid.SHORT,
        );
      }
    } catch (e) {
      console.error('Failed to refresh item stock', e);
    } finally {
      setIsRefreshingSystem(null);
    }
  };

  const handleRefreshAllSystemStock = async () => {
    if (isOffline) {
      Alert.alert(t('element.error'), t('element.mustConnectInternet'));
      return;
    }

    Alert.alert(
      t('warehouse.stockOpname.refreshAllStockTitle'),
      t('warehouse.stockOpname.refreshAllStockContent'),
      [
        { text: t('element.cancel'), style: 'cancel' },
        {
          text: t('general.process'),
          onPress: async () => {
            try {
              setIsSyncingAll(true);
              const response = await apiClient.get('/api/bridge/stock_system');
              if (response.data) {
                const stockMap = new Map<string, number>(
                  response.data.map((s: any) => [`${s.PKey}_${s.Source}`, Number(s.Stock)]),
                );
                setItems(prev =>
                  prev.map(item => {
                    const key = `${item.product_id}_${item.source || 'NON'}`;
                    const sysStock =
                      stockMap.get(key) ??
                      stockMap.get(`${item.product_id}_PKP`) ??
                      stockMap.get(`${item.product_id}_NON`) ??
                      item.sys_stock;
                    return {
                      ...item,
                      sys_stock: sysStock,
                    };
                  }),
                );
                setStock(response.data);
                await AsyncStorage.setItem(
                  'stock_system_cache',
                  JSON.stringify(response.data),
                );
                setIsDirty(true);
                ToastAndroid.show(
                  t('warehouse.stockOpname.allStockRefreshed'),
                  ToastAndroid.SHORT,
                );
              }
            } catch (e) {
              console.error('Failed to refresh all stock', e);
            } finally {
              setIsSyncingAll(false);
            }
          },
        },
      ],
    );
  };

  const resetForm = () => {
    setSelectedProduct(null);
    setInitialQty({ qty1: 0, qty2: 0, qty3: 0, qty4: 0 });
    setProductSearch('');
    setShowSearchResults(false);
    setIsEdit(false);
    setEditingId(null);
  };

  const handleScroll = (event: any) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;

    // Safety check for valid dimensions
    if (!layoutMeasurement || !contentSize) return;

    // Show button if we are not at the bottom (with 100px buffer)
    const isCloseToBottom =
      layoutMeasurement.height + contentOffset.y >= contentSize.height - 100;
    const isUserScrolled = contentOffset.y > 300;

    if (isCloseToBottom) {
      if (showScrollToBottom) setShowScrollToBottom(false);
    } else if (
      isUserScrolled &&
      !showScrollToBottom &&
      filteredItems.length > 5
    ) {
      setShowScrollToBottom(true);
    } else if (!isUserScrolled && showScrollToBottom) {
      setShowScrollToBottom(false);
    }
  };

  const scrollToBottom = useCallback(() => {
    if (scrollViewRef.current) {
      scrollViewRef.current.scrollToEnd({ animated: true });
    }
  }, []);

  const getSystemStock = useCallback(
    (productId: string, source?: string) => {
      if (source) {
        const found = stock?.find(
          (s: any) => s.PKey === productId && s.Source === source,
        );
        if (found) return found.Stock || 0;
      }
      return (
        stock?.find((s: any) => s.PKey === productId)?.Stock || 0
      );
    },
    [stock],
  );

  const calculateTotal = useCallback((item: InvoiceItem) => {
    return (
      (item.qty1 || 0) * (item.ratio1 || 0) +
      (item.qty2 || 0) * (item.ratio2 || 0) +
      (item.qty3 || 0) * (item.ratio3 || 0) +
      (item.qty4 || 0) * (item.ratio4 || 0)
    );
  }, []);

  const getDifference = useCallback(
    (item: InvoiceItem) => {
      const total = calculateTotal(item);
      const sysStock =
        item.sys_stock !== undefined
          ? Number(item.sys_stock)
          : getSystemStock(item.product_id, item.source);
      return total - sysStock;
    },
    [calculateTotal, getSystemStock],
  );

  const handleShowDetail = useCallback((prod: any) => {
    setStockDetailProduct(prod);
    setShowStockDetail(true);
  }, []);

  const filteredItems = useMemo(() => {
    return items
      .filter(item => {
        const prodName =
          item.product_name ||
          cachedProducts.find(p => p.id === item.product_id)?.name ||
          '';
        const matchesSearch = prodName
          .toLowerCase()
          .includes(searchQuery.toLowerCase());
        if (hideEmpty) {
          const diff = getDifference(item);
          return matchesSearch && diff !== 0;
        }
        return matchesSearch;
      })
      .map(item => ({
        ...item,
        product_name:
          item.product_name ||
          cachedProducts.find(p => p.id === item.product_id)?.name ||
          'Unknown',
      }));
  }, [items, searchQuery, hideEmpty, cachedProducts, stock]);

  const getProductSource = useCallback(
    (productId: string) => {
      return stock?.find((s: any) => s.PKey === productId)?.Source || '';
    },
    [stock],
  );

  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      {(invoiceLoading || isSaving || isSyncingAll) && (
        <View className="absolute inset-0 z-50 flex items-center justify-center bg-black/30">
          <View className="bg-card p-6 rounded-2xl shadow-xl items-center border border-border">
            <ActivityIndicator size="large" color={colors.primary} />
            <Text className="mt-4 font-black uppercase text-xs tracking-widest text-foreground">
              {isSyncingAll
                ? t('general.syncing')
                : isSaving
                  ? t('general.saving')
                  : t('general.loading')}
            </Text>
          </View>
        </View>
      )}

      {/* Dynamic Header */}
      <View className="bg-card border-b border-border shadow-md">
        <View className="flex-row items-center px-4 py-3">
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            className="p-2 -ml-2 rounded-full"
          >
            <ArrowLeft size={24} color={colors.foreground} />
          </TouchableOpacity>
          <View className="flex-1 ml-1 overflow-hidden">
            <View className="flex-row items-center">
              <Text
                className="text-lg font-black text-foreground"
                numberOfLines={1}
              >
                {_invoice
                  ? `SO #${_invoice}`
                  : t('warehouse.stockOpname.newOpname')}
              </Text>
              {isDirty && status === 0 && (
                <View className="w-2 h-2 rounded-full bg-destructive ml-2 animate-pulse" />
              )}
            </View>
            <Pressable
              onPress={() => setShowDateModal(true)}
              className="flex-row items-center opacity-60"
            >
              <Calendar size={10} color={colors.foreground} className="mr-1" />
              <Text className="ml-1 text-[10px] font-bold text-foreground">
                {moment(date).format('DD MMM YYYY')}
              </Text>
              <Text className="mx-1 text-foreground">•</Text>
              <View className="flex-1">
                <Text
                  className="text-[10px] font-bold text-foreground"
                  numberOfLines={1}
                >
                  {notes || t('warehouse.stockOpname.tapToAddNotes')}
                </Text>
              </View>
            </Pressable>
          </View>
          <View className="flex-row items-center gap-1">
            <TouchableOpacity
              onPress={() => setShowOptions(!showOptions)}
              className={cn('p-2 rounded-xl', showOptions && 'bg-primary/10')}
            >
              <Filter
                size={20}
                color={showOptions ? colors.primary : colors.foreground}
              />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => syncAllProducts(true)}
              disabled={isSyncingAll}
              className={cn('p-2', isSyncingAll && 'opacity-50')}
            >
              <RotateCcw
                size={20}
                color={colors.primary}
                className={cn(isSyncingAll && 'animate-spin')}
              />
            </TouchableOpacity>
            {status === 0 && (
              <TouchableOpacity
                onPress={handleRefreshAllSystemStock}
                disabled={isSyncingAll}
                className={cn('p-2', isSyncingAll && 'opacity-50')}
              >
                <RefreshCw
                  size={20}
                  color={colors.primary}
                  className={cn(isSyncingAll && 'animate-spin')}
                />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>

      {/* Warehouse Selector Bar */}
      <View className="px-4 py-2 bg-card/60 border-b border-border flex-row items-center justify-between">
        <Text className="text-xs text-muted-foreground font-semibold">
          Gudang Opname
        </Text>
        <TouchableOpacity
          onPress={() => setShowLocationModal(true)}
          className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/25"
        >
          <Text className="text-xs font-bold text-primary">
            {selectedLocation.location_name || 'Semua Gudang (All)'}
          </Text>
          <ChevronDown size={14} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Warehouse Picker Modal */}
      <Modal
        visible={showLocationModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLocationModal(false)}
      >
        <Pressable
          className="flex-1 bg-black/50 justify-center px-6"
          onPress={() => setShowLocationModal(false)}
        >
          <Pressable
            className="bg-card rounded-2xl border border-border p-4 max-h-[70%]"
            onPress={e => e.stopPropagation()}
          >
            <Text className="text-base font-bold text-foreground mb-3">
              Pilih Gudang Stock Opname
            </Text>
            <ScrollView>
              {[
                { AccLoc: null, Descr: 'Semua Gudang (All)', value: '' },
                ...warehouses
                  .map((w: any) => {
                    const label = String(w.name || w.Descr || '').trim();
                    return {
                      AccLoc: w.AccLoc ? Number(w.AccLoc) : null,
                      Descr: label,
                      value: label,
                    };
                  })
                  .filter(w => Boolean(w.Descr)),
              ].map((opt, idx) => {
                const isSelected = selectedLocation.location_name === opt.value;
                return (
                  <TouchableOpacity
                    key={`${opt.value}-${idx}`}
                    onPress={async () => {
                      setSelectedLocation({
                        acc_loc: opt.AccLoc,
                        location_name: opt.value,
                      });
                      setIsDirty(true);
                      setShowLocationModal(false);
                      if (!isOffline) {
                        try {
                          const stockRes = await apiClient.get('/api/bridge/stock_system', {
                            params: opt.value ? { location_name: opt.value } : {},
                          });
                          if (stockRes.data) {
                            setStock(stockRes.data);
                            const sMap = new Map<string, number>(
                              stockRes.data.map((s: any) => [
                                `${s.PKey}_${s.Source}`,
                                Number(s.Stock),
                              ]),
                            );
                            setItems(prev =>
                              prev.map(it => {
                                const found =
                                  sMap.get(`${it.product_id}_${it.source || 'PKP'}`) ??
                                  sMap.get(`${it.product_id}_PKP`) ??
                                  sMap.get(`${it.product_id}_NON`);
                                return found !== undefined
                                  ? { ...it, sys_stock: found }
                                  : it;
                              }),
                            );
                          }
                        } catch {}
                      }
                    }}
                    className={
                      isSelected
                        ? 'p-3 rounded-xl bg-primary/15 border border-primary/30 mb-2 flex-row justify-between items-center'
                        : 'p-3 rounded-xl bg-secondary/40 border border-border/50 mb-2 flex-row justify-between items-center'
                    }
                  >
                    <Text
                      className={
                        isSelected
                          ? 'font-bold text-primary text-sm'
                          : 'font-medium text-foreground text-sm'
                      }
                    >
                      {opt.Descr}
                    </Text>
                    {isSelected && <CheckCircle size={16} color={colors.primary} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Unsaved Notification Bar */}
      {isDirty && status === 0 && (
        <View className="bg-amber-500/5 border-t border-amber-500/20 px-4 py-1.5 flex-row items-center justify-center">
          <View className="flex-row items-center gap-2">
            <FileWarning size={10} color={colors.amber} className="mr-2" />
            <Text className="text-[10px] font-bold text-amber-500 uppercase tracking-tighter">
              {t('alert.unsavedChanges.notification') || 'Pending Changes'}
            </Text>
          </View>
        </View>
      )}
      {/* Filter Options Menu */}
      {showOptions && (
        <View className="px-4 py-2 flex-row gap-2">
          {canViewSystemStock && (
            <>
              <Button
                variant={showSystemStock ? 'default' : 'outline'}
                size="sm"
                className="flex-1 h-10 rounded-xl"
                onPress={() => setShowSystemStock(!showSystemStock)}
                label={t('warehouse.stockOpname.system')}
                leftIcon={
                  <Eye
                    size={12}
                    color={showSystemStock ? '#fff' : colors.primary}
                  />
                }
              />
              <Button
                variant={hideEmpty ? 'default' : 'outline'}
                size="sm"
                className="flex-1 h-10 rounded-xl"
                onPress={() => setHideEmpty(!hideEmpty)}
                label={t('warehouse.stockOpname.difference')}
                leftIcon={
                  <Filter
                    size={12}
                    color={hideEmpty ? '#fff' : colors.primary}
                  />
                }
              />
            </>
          )}
          <Button
            variant={showSearch ? 'default' : 'outline'}
            size="sm"
            className="flex-1 h-10 rounded-xl"
            onPress={() => setShowSearch(!showSearch)}
            label={t('general.search')}
            leftIcon={
              <Search size={12} color={showSearch ? '#fff' : colors.primary} />
            }
          />
        </View>
      )}
      {/* Main Content Area */}
      <View className="flex-1">
        {/* Add Product Zone - unified card */}
        {status === 0 && !isEdit && (
          <View className="bg-card border-b-2 border-primary/10 shadow-lg">
            {/* Section label + Search Input */}
            <View className="px-4 pt-4 pb-3">
              <Text className="text-[9px] font-black text-primary/70 uppercase tracking-[2px] mb-2">
                {selectedProduct
                  ? t('warehouse.stockOpname.selectedProduct')
                  : t('warehouse.stockOpname.selectProduct')}
              </Text>
              <Input
                placeholder={t(
                  'warehouse.stockOpname.searchProductPlaceholder',
                )}
                value={productSearch}
                onChangeText={v => {
                  setProductSearch(v);
                  setShowSearchResults(v.length > 0);
                  if (v.length === 0) setSelectedProduct(null);
                }}
                onFocus={() =>
                  productSearch.length > 0 && setShowSearchResults(true)
                }
                className="h-13 rounded-2xl bg-secondary/60 border-border/50"
                leftIcon={
                  <Search
                    size={18}
                    color={
                      selectedProduct ? colors.primary : colors.mutedForeground
                    }
                  />
                }
                rightIcon={
                  productSearch ? (
                    <TouchableOpacity
                      onPress={() => resetForm()}
                      className="p-1"
                    >
                      <X size={16} color={colors.mutedForeground} />
                    </TouchableOpacity>
                  ) : null
                }
              />
            </View>

            {/* Inline Search Results Dropdown */}
            {showSearchResults && (
              <View
                className="mx-4 mb-3 rounded-2xl overflow-hidden border border-border/60 bg-background shadow-md"
                style={{ maxHeight: 220 }}
              >
                <FlatList
                  data={products}
                  keyExtractor={item => item.id}
                  keyboardShouldPersistTaps="handled"
                  nestedScrollEnabled
                  ListHeaderComponent={
                    isSyncingAll ? (
                      <View className="px-3 py-1.5 bg-primary/5 flex-row items-center gap-2">
                        <ActivityIndicator
                          size="small"
                          color={colors.primary}
                        />
                        <Text className="text-[10px] text-primary font-bold">
                          {t('warehouse.stockOpname.syncingDatabase')}
                        </Text>
                      </View>
                    ) : null
                  }
                  ListEmptyComponent={
                    !isSyncingAll ? (
                      <View className="py-8 items-center justify-center gap-2">
                        <Search size={28} color={colors.mutedForeground} />
                        <Text className="text-muted-foreground text-xs font-bold">
                          {t('warehouse.stockOpname.noProductsFound')}
                        </Text>
                        {!isOffline && (
                          <TouchableOpacity
                            onPress={() => syncAllProducts()}
                            className="mt-1 px-3 py-1.5 bg-primary/10 rounded-xl"
                          >
                            <Text className="text-primary text-xs font-bold">
                              {t('warehouse.stockOpname.syncFullDatabase')}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    ) : null
                  }
                  renderItem={({ item: prod, index }) => {
                    const source = getProductSource(prod.id);
                    const isFirst = index === 0;
                    return (
                      <TouchableOpacity
                        onPress={() => {
                          setSelectedProduct(prod);
                          setProductSearch(prod.name);
                          setShowSearchResults(false);
                          Keyboard.dismiss();
                        }}
                        className={cn(
                          'px-4 py-2.5 flex-row items-center gap-2 active:bg-primary/5',
                          !isFirst && 'border-t border-border/30',
                        )}
                        activeOpacity={0.6}
                      >
                        <View className="flex-1">
                          <Text className="font-bold text-foreground text-sm">
                            {prod.name}
                          </Text>
                          <View className="flex-row items-center gap-1.5 mt-0.5">
                            {canViewSystemStock && (
                              <View className="bg-primary/8 px-1.5 py-0.5 rounded-md">
                                <Text className="text-[9px] font-black text-primary">
                                  {formatSplitStock(
                                    Number(prod.stock || 0),
                                    prod,
                                  )}
                                </Text>
                              </View>
                            )}
                            {source && (
                              <View
                                className={cn(
                                  'px-1.5 py-0.5 rounded-md',
                                  source === 'PKP'
                                    ? 'bg-yellow-500/10'
                                    : 'bg-blue-500/10',
                                )}
                              >
                                <Text
                                  className={cn(
                                    'text-[8px] font-black uppercase',
                                    source === 'PKP'
                                      ? 'text-yellow-600'
                                      : 'text-blue-600',
                                  )}
                                >
                                  {source}
                                </Text>
                              </View>
                            )}
                          </View>
                        </View>
                        <ChevronDown
                          size={14}
                          color={colors.mutedForeground}
                          className="-rotate-90 opacity-40"
                        />
                      </TouchableOpacity>
                    );
                  }}
                />
              </View>
            )}

            {/* Quantity Form - shown when product is selected */}
            {selectedProduct && (
              <ProductQuantityForm
                selectedProduct={selectedProduct}
                isEdit={isEdit}
                initialQty={initialQty}
                isOffline={isOffline}
                formatSplitStock={formatSplitStock}
                resetForm={resetForm}
                onAdd={addItem}
                onUpdate={updateItem}
                setIsDirty={setIsDirty}
                qtyInputRef={qtyInputRef}
                colors={colors}
                t={t}
                canViewSystemStock={canViewSystemStock}
              />
            )}
          </View>
        )}

        {/* Edit mode form (separate since isEdit hides the search zone above) */}
        {isEdit && selectedProduct && (
          <View className="bg-card border-b-2 border-blue-500/20 shadow-lg">
            <ProductQuantityForm
              selectedProduct={selectedProduct}
              isEdit={isEdit}
              initialQty={initialQty}
              isOffline={isOffline}
              formatSplitStock={formatSplitStock}
              resetForm={resetForm}
              onAdd={addItem}
              onUpdate={updateItem}
              setIsDirty={setIsDirty}
              qtyInputRef={qtyInputRef}
              colors={colors}
              t={t}
              canViewSystemStock={canViewSystemStock}
            />
          </View>
        )}

        {/* List Search Filter - Sticky Top */}
        {showSearch && (
          <View className="px-4 pt-2 z-10 bg-background">
            <Input
              placeholder={t('warehouse.stockOpname.filterListedItems')}
              value={searchQuery}
              onChangeText={setSearchQuery}
              className="h-11 bg-muted/30 border-input rounded-xl"
              leftIcon={<Search size={16} color={colors.mutedForeground} />}
              rightIcon={
                searchQuery ? (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <X size={14} color={colors.mutedForeground} />
                  </TouchableOpacity>
                ) : null
              }
            />
          </View>
        )}

        {/* Main List */}
        <FlatList
          ref={scrollViewRef}
          data={filteredItems}
          keyExtractor={item => item.id}
          className="flex-1"
          contentContainerStyle={{ padding: 16 }}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => {
            // Auto-scroll only if we added an item
            if (items.length > itemsCountRef.current) {
              scrollToBottom();
            }
            itemsCountRef.current = items.length;
          }}
          ListHeaderComponent={
            <>
              {/* Offline & Sync Status Banners */}
              {isOffline && (
                <View className="mb-4 p-4 bg-orange-500/10 border border-orange-500/30 rounded-2xl flex-row items-center justify-center">
                  <Cloud size={16} color="#f97316" className="mr-2" />
                  <Text className="text-orange-600 font-bold text-sm">
                    {t('element.offline')} • {t('element.showingCachedData')}
                  </Text>
                </View>
              )}

              {!isOffline && queue.length > 0 && (
                <TouchableOpacity
                  onPress={() => processQueue()}
                  disabled={isSyncing}
                  className="mb-4 p-4 bg-primary/10 border border-primary/30 rounded-2xl flex-row items-center justify-between"
                >
                  <View className="flex-row items-center">
                    <RefreshCw
                      size={18}
                      color={colors.primary}
                      className={cn('mr-3', isSyncing && 'animate-spin')}
                    />
                    <View>
                      <Text className="text-primary font-bold text-sm">
                        {t('element.pendingActions')} ({queue.length})
                      </Text>
                      <Text className="text-primary/60 text-[10px] uppercase font-black">
                        {isSyncing
                          ? t('warehouse.stockOpname.syncingShort')
                          : t('element.syncNow')}
                      </Text>
                    </View>
                  </View>
                  <ChevronDown
                    size={16}
                    color={colors.primary}
                    className="-rotate-90 opacity-50"
                  />
                </TouchableOpacity>
              )}
            </>
          }
          ListEmptyComponent={
            <View className="py-20 items-center justify-center opacity-30">
              <FileText size={64} color={colors.mutedForeground} />
              <Text className="mt-4 font-bold text-muted-foreground">
                {t('general.noData')}
              </Text>
            </View>
          }
          renderItem={({ item, index }) => (
            <InvoiceItemRow
              item={item}
              index={index}
              status={status}
              showSystemStock={showSystemStock}
              onEdit={startEdit}
              onDelete={deleteItem}
              onShowDetail={handleShowDetail}
              onRefreshItem={handleRefreshItem}
              isRefreshing={isRefreshingSystem === item.product_id}
              getProductSource={getProductSource}
              getDifference={getDifference}
              getSystemStock={getSystemStock}
              calculateTotal={calculateTotal}
              formatSplitStock={formatSplitStock}
              colors={colors}
              t={t}
            />
          )}
          ListFooterComponent={<View className="h-40" />}
        />
      </View>

      {/* Scroll to Bottom Button - Modern Centered Style */}
      {showScrollToBottom && (
        <View
          className="absolute left-0 right-0 items-center z-50"
          style={{ bottom: insets.bottom + 90 }}
          pointerEvents="box-none"
        >
          <TouchableOpacity
            onPress={scrollToBottom}
            className="bg-primary/90 w-12 h-12 rounded-full shadow-2xl items-center justify-center border-2 border-white/20"
            activeOpacity={0.7}
            style={{ elevation: 8 }}
          >
            <ChevronDown size={28} color="#fff" strokeWidth={3} />
          </TouchableOpacity>
        </View>
      )}

      {/* Floating Action Buttons */}
      <View
        className="absolute right-6 flex-row gap-3"
        style={{ bottom: insets.bottom + 24 }}
      >
        <TouchableOpacity
          onPress={handleSave}
          className="bg-primary p-5 rounded-full shadow-2xl items-center justify-center"
        >
          <Save size={28} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Modals */}
      <Modal
        visible={showDateModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowDateModal(false)}
      >
        <View className="flex-1 bg-black/50 justify-end">
          <View className="bg-background rounded-t-[40px] p-8 shadow-2xl">
            <View className="flex-row items-center justify-between mb-8">
              <Text className="text-2xl font-black text-foreground">
                {t('warehouse.stockOpname.opnameDetails')}
              </Text>
              <TouchableOpacity
                onPress={() => setShowDateModal(false)}
                className="p-2 bg-secondary/10 rounded-full"
              >
                <X size={24} color={colors.foreground} />
              </TouchableOpacity>
            </View>
            <View className="mb-6">
              <Text className="text-[10px] font-black text-muted-foreground uppercase mb-2 ml-1">
                {t('warehouse.stockOpname.transactionDate')}
              </Text>
              <DatePicker
                value={date}
                onChange={d => {
                  setDate(d);
                  setIsDirty(true);
                }}
              />
            </View>
            <View className="mb-10">
              <Text className="text-[10px] font-black text-muted-foreground uppercase mb-2 ml-1">
                {t('warehouse.stockOpname.notesRemarks')}
              </Text>
              <Input
                value={notes}
                onChangeText={v => {
                  setNotes(v);
                  setIsDirty(true);
                }}
                placeholder={t('warehouse.stockOpname.addNotesPlaceholder')}
                multiline
                className="min-h-[100px] text-base bg-muted/30 border border-input rounded-2xl px-4"
              />
            </View>
            <Button
              label={t('warehouse.stockOpname.saveDetails')}
              onPress={() => setShowDateModal(false)}
              className="h-16 rounded-3xl shadow-xl shadow-primary/20"
              labelClasses="font-black uppercase tracking-[2px]"
            />
          </View>
        </View>
      </Modal>

      {/* Stock Detail Modal */}
      <Modal
        visible={showStockDetail}
        transparent
        animationType="slide"
        onRequestClose={() => setShowStockDetail(false)}
      >
        <View className="flex-1 bg-black/50 justify-end">
          <View className="bg-card rounded-t-3xl overflow-hidden shadow-2xl max-h-[85%]">
            <View className="p-6 border-b border-border flex-row justify-between items-center">
              <View>
                <Text className="text-xl font-black text-foreground">
                  {t('warehouse.stockOpname.stockDetails')}
                </Text>
                <Text className="text-primary font-bold text-sm mt-0.5">
                  {stockDetailProduct?.name}
                </Text>
              </View>
            </View>
            <ScrollView className="p-4 max-h-[500px]">
              {warehouseLoading ? (
                <View className="py-20 items-center justify-center">
                  <ActivityIndicator size="large" color={colors.primary} />
                </View>
              ) : !stockByWarehouse || stockByWarehouse.length === 0 ? (
                <View className="py-20 items-center">
                  <Text className="text-muted-foreground mb-6 font-bold">
                    {t('warehouse.stockOpname.noStockInfo')}
                  </Text>
                  <Button
                    label={t('warehouse.stockOpname.retry')}
                    onPress={() => refetchWarehouseData()}
                    variant="outline"
                  />
                </View>
              ) : (
                stockByWarehouse.map((wh: any, idx: number) => (
                  <View
                    key={idx}
                    className="flex-row border-b border-border/50 py-4 px-2 items-center"
                  >
                    <View className="flex-[2]">
                      <Text className="text-sm text-foreground font-black">
                        {wh.Descr}
                      </Text>
                      <Text
                        className={cn(
                          'text-[10px] font-black uppercase mt-0.5',
                          wh.Source === 'PKP'
                            ? 'text-yellow-600'
                            : 'text-blue-600',
                        )}
                      >
                        {wh.Source}
                      </Text>
                    </View>
                    <Text className="flex-[3] text-sm text-right font-bold text-foreground">
                      {formatSplitStock(
                        Number(wh.Stock),
                        stockDetailProduct as Product,
                      )}
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>
            <View className="p-6 pb-10">
              <Button
                label={t('general.close')}
                onPress={() => setShowStockDetail(false)}
                className="rounded-2xl"
              />
            </View>
          </View>
        </View>
      </Modal>

      {invoiceLoading && <Loading isLoading={true} />}
      {isSyncingAll && (
        <Modal transparent visible={isSyncingAll}>
          <View className="flex-1 bg-black/60 items-center justify-center px-10">
            <View className="bg-card w-full p-8 rounded-[40px] shadow-2xl items-center">
              <View className="w-20 h-20 bg-primary/10 rounded-full items-center justify-center mb-6">
                <RefreshCw
                  size={40}
                  color={colors.primary}
                  className="animate-spin"
                />
              </View>
              <Text className="text-xl font-black text-foreground mb-2 text-center">
                {t('warehouse.stockOpname.syncingProductTitle')}
              </Text>
              <Text className="text-muted-foreground text-center mb-10 font-medium">
                {t('warehouse.stockOpname.syncingProductSubtitle')}
              </Text>

              {/* Progress Bar */}
              <View className="w-full h-3 bg-secondary rounded-full overflow-hidden mb-4">
                <View
                  className="h-full bg-primary"
                  style={{ width: `${syncProgress * 100}%` }}
                />
              </View>
              <Text className="font-black text-primary text-xs uppercase tracking-widest">
                {Math.round(syncProgress * 100)}% {t('general.loading')}
              </Text>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}
