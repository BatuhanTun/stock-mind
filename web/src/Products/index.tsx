import { useEffect, useMemo, useState } from 'react';
import {
  AppstoreOutlined,
  BarsOutlined,
  DeleteOutlined,
  EditOutlined,
  InboxOutlined,
  PlusOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Image,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Segmented,
  Skeleton,
  Space,
  Table,
  Typography,
  message,
  type TableColumnsType,
} from 'antd';

import {
  createProduct,
  deleteProduct,
  getProducts,
  updateProduct,
  type Product,
  type ProductInput,
} from '../api/products';
import ListPagination from '../components/ListPagination';
import { useTranslation } from '../i18n';

const { Paragraph, Text, Title } = Typography;
const VIEW_STORAGE_KEY = 'stockmind.products.view';
const SEARCH_DELAY_MS = 300;

type ViewMode = 'card' | 'table';

const getInitialView = (): ViewMode => (localStorage.getItem(VIEW_STORAGE_KEY) === 'table' ? 'table' : 'card');

function Products() {
  const { locale, t } = useTranslation();
  const [form] = Form.useForm<ProductInput>();
  const [messageApi, messageContext] = message.useMessage();
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [listRevision, setListRevision] = useState(0);
  const [pagination, setPagination] = useState<{ locale: 'tr' | 'en'; cursors: string[] }>({
    locale: 'tr',
    cursors: [],
  });
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>(getInitialView);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const currencyFormatter = useMemo(
    () =>
      new Intl.NumberFormat(locale === 'tr' ? 'tr-TR' : 'en-US', {
        style: 'currency',
        currency: 'TRY',
      }),
    [locale]
  );

  const query = search.trim();
  const searchLocale = query ? locale : 'tr';
  const cursors = pagination.locale === searchLocale ? pagination.cursors : [];
  const cursor = cursors.at(-1);
  const emptyMessage = t(query && !loadError ? 'products.search.empty' : 'products.empty');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    setNextCursor(null);

    const timeout = window.setTimeout(
      async () => {
        try {
          const result = await getProducts({ search: query, locale: searchLocale, cursor, signal: controller.signal });
          if (!controller.signal.aborted) {
            setProducts(result.items);
            setNextCursor(result.nextCursor);
          }
        } catch {
          if (!controller.signal.aborted) {
            setProducts([]);
            setLoadError(true);
          }
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      },
      query && !cursor ? SEARCH_DELAY_MS : 0
    );

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [cursor, listRevision, query, searchLocale]);

  const refreshProducts = () => {
    setPagination({ locale: searchLocale, cursors: [] });
    setListRevision((revision) => revision + 1);
  };

  const changeView = (nextView: ViewMode) => {
    setView(nextView);
    localStorage.setItem(VIEW_STORAGE_KEY, nextView);
  };

  const openCreateModal = () => {
    setEditingProduct(null);
    form.resetFields();
    setModalOpen(true);
  };

  const openUpdateModal = (product: Product) => {
    setEditingProduct(product);
    form.setFieldsValue({ name: product.name, quantity: product.quantity, price: product.price });
    setModalOpen(true);
  };

  const saveProduct = async (values: ProductInput) => {
    setSaving(true);
    try {
      if (editingProduct) {
        await updateProduct(editingProduct.id, values);
        messageApi.success(t('products.message.updated'));
      } else {
        await createProduct(values);
        messageApi.success(t('products.message.created'));
      }
      setModalOpen(false);
      refreshProducts();
    } catch {
      messageApi.error(t('products.message.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const removeProduct = async (product: Product) => {
    setDeletingProductId(product.id);
    try {
      await deleteProduct(product.id);
      setProducts((currentProducts) => currentProducts.filter((currentProduct) => currentProduct.id !== product.id));
      refreshProducts();
      messageApi.success(t('products.message.deleted'));
    } catch {
      messageApi.error(t('products.message.deleteError'));
    } finally {
      setDeletingProductId(null);
    }
  };

  const columns: TableColumnsType<Product> = [
    {
      title: t('products.fields.product'),
      key: 'product',
      render: (_, product) => (
        <div className="product-table-name">
          <ProductImage product={product} />
          <Text strong>{product.name}</Text>
        </div>
      ),
    },
    {
      title: t('products.fields.quantity'),
      dataIndex: 'quantity',
      key: 'quantity',
      sorter: (first, second) => first.quantity - second.quantity,
      showSorterTooltip: { title: t('products.pagination.sortPage') },
      render: (quantity: number) => t('products.quantityValue', { count: quantity }),
    },
    {
      title: t('products.fields.price'),
      dataIndex: 'price',
      key: 'price',
      sorter: (first, second) => first.price - second.price,
      showSorterTooltip: { title: t('products.pagination.sortPage') },
      render: (price: number) => currencyFormatter.format(price),
    },
    {
      title: t('products.fields.actions'),
      key: 'actions',
      align: 'right',
      render: (_, product) => (
        <Space>
          <Button icon={<EditOutlined />} onClick={() => openUpdateModal(product)}>
            {t('products.update')}
          </Button>
          <DeleteProductButton product={product} loading={deletingProductId === product.id} onConfirm={removeProduct} />
        </Space>
      ),
    },
  ];

  return (
    <section className="workspace-page products-page">
      {messageContext}
      <div className="products-heading-row">
        <div className="page-heading">
          <Title level={2}>{t('products.title')}</Title>
          <Paragraph>{t('products.description')}</Paragraph>
        </div>
        <Button type="primary" size="large" icon={<PlusOutlined />} onClick={openCreateModal}>
          {t('products.add')}
        </Button>
      </div>

      <div className="products-toolbar">
        <Input
          className="products-search"
          size="large"
          type="search"
          prefix={<SearchOutlined aria-hidden="true" />}
          allowClear
          aria-label={t('products.search.label')}
          placeholder={t('products.search.placeholder')}
          value={search}
          onChange={(event) => {
            const value = event.target.value;
            setSearch(value);
            if (value.trim() !== query) setPagination({ locale: searchLocale, cursors: [] });
          }}
        />
        <Segmented<ViewMode>
          size="large"
          value={view}
          options={[
            { label: t('products.view.card'), value: 'card', icon: <AppstoreOutlined /> },
            { label: t('products.view.table'), value: 'table', icon: <BarsOutlined /> },
          ]}
          onChange={changeView}
        />
      </div>

      {loadError && <Alert showIcon type="error" message={t('products.loadError')} className="products-alert" />}

      {view === 'card' ? (
        <CardView
          loading={loading}
          products={products}
          emptyMessage={emptyMessage}
          currencyFormatter={currencyFormatter}
          onUpdate={openUpdateModal}
          deletingProductId={deletingProductId}
          onDelete={removeProduct}
        />
      ) : (
        <Table<Product>
          className="products-table"
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={products}
          locale={{ emptyText: <Empty description={emptyMessage} /> }}
          pagination={false}
          scroll={{ x: 720 }}
        />
      )}

      <ListPagination
        label={t('products.pagination.label')}
        page={cursors.length + 1}
        hasNext={Boolean(nextCursor)}
        disabled={loading}
        onPrevious={() => setPagination({ locale: searchLocale, cursors: cursors.slice(0, -1) })}
        onNext={() => {
          if (nextCursor) setPagination({ locale: searchLocale, cursors: [...cursors, nextCursor] });
        }}
      />

      <Modal
        destroyOnHidden
        open={modalOpen}
        title={editingProduct ? t('products.modal.updateTitle') : t('products.modal.createTitle')}
        okText={t('products.modal.save')}
        cancelText={t('products.modal.cancel')}
        confirmLoading={saving}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}>
        <Form<ProductInput> form={form} layout="vertical" requiredMark={false} onFinish={saveProduct}>
          <Form.Item
            label={t('products.fields.name')}
            name="name"
            rules={[{ required: true, message: t('products.validation.name') }]}>
            <Input />
          </Form.Item>
          <Form.Item
            label={t('products.fields.quantity')}
            name="quantity"
            rules={[{ required: true, message: t('products.validation.quantity') }]}>
            <InputNumber min={0} precision={0} className="product-number-input" />
          </Form.Item>
          <Form.Item
            label={t('products.fields.price')}
            name="price"
            rules={[{ required: true, message: t('products.validation.price') }]}>
            <InputNumber min={0} precision={2} className="product-number-input" />
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}

interface CardViewProps {
  loading: boolean;
  products: Product[];
  emptyMessage: string;
  currencyFormatter: Intl.NumberFormat;
  onUpdate: (product: Product) => void;
  deletingProductId: string | null;
  onDelete: (product: Product) => Promise<void>;
}

function CardView({
  loading,
  products,
  emptyMessage,
  currencyFormatter,
  onUpdate,
  deletingProductId,
  onDelete,
}: CardViewProps) {
  const { t } = useTranslation();

  if (loading) {
    return (
      <Row gutter={[18, 18]}>
        {Array.from({ length: 6 }, (_, index) => (
          <Col xs={24} md={12} xl={8} key={index}>
            <Card className="product-card">
              <Skeleton active />
            </Card>
          </Col>
        ))}
      </Row>
    );
  }

  if (products.length === 0) return <Empty className="products-empty" description={emptyMessage} />;

  return (
    <Row gutter={[18, 18]}>
      {products.map((product) => (
        <Col xs={24} md={12} xl={8} key={product.id}>
          <Card className="product-card" bordered={false}>
            <div className="product-card-main">
              <ProductImage product={product} />
              <div className="product-card-info">
                <Title level={4}>{product.name}</Title>
                <div className="product-stat">
                  <Text type="secondary">{t('products.fields.quantity')}</Text>
                  <Text strong>{t('products.quantityValue', { count: product.quantity })}</Text>
                </div>
                <div className="product-stat">
                  <Text type="secondary">{t('products.fields.price')}</Text>
                  <Text strong>{currencyFormatter.format(product.price)}</Text>
                </div>
              </div>
            </div>
            <div className="product-card-actions">
              <Button block icon={<EditOutlined />} onClick={() => onUpdate(product)}>
                {t('products.update')}
              </Button>
              <DeleteProductButton product={product} loading={deletingProductId === product.id} onConfirm={onDelete} />
            </div>
          </Card>
        </Col>
      ))}
    </Row>
  );
}

interface DeleteProductButtonProps {
  product: Product;
  loading: boolean;
  onConfirm: (product: Product) => Promise<void>;
}

function DeleteProductButton({ product, loading, onConfirm }: DeleteProductButtonProps) {
  const { t } = useTranslation();

  return (
    <Popconfirm
      placement="topRight"
      title={t('products.deleteConfirm.title')}
      description={t('products.deleteConfirm.description', { name: product.name })}
      okText={t('products.deleteConfirm.confirm')}
      cancelText={t('products.deleteConfirm.cancel')}
      okButtonProps={{ danger: true }}
      onConfirm={() => onConfirm(product)}>
      <Button
        danger
        aria-label={t('products.delete')}
        title={t('products.delete')}
        icon={<DeleteOutlined />}
        loading={loading}
      />
    </Popconfirm>
  );
}

function ProductImage({ product }: { product: Product }) {
  return product.imageUrl ? (
    <Image
      className="product-image"
      width={96}
      height={96}
      src={product.imageUrl}
      alt={product.name}
      loading="lazy"
      placeholder={<div className="product-image-loading" aria-hidden="true" />}
      preview={false}
    />
  ) : (
    <div className="product-image-placeholder" aria-hidden="true">
      <InboxOutlined />
    </div>
  );
}

export default Products;
