import { useEffect, useState } from 'react';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import {
  Alert,
  Avatar,
  Button,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Table,
  Typography,
  message,
  type TableColumnsType,
} from 'antd';

import { createUser, deleteUser, getUsers, type CreateUserInput, type User } from '../api/users';
import ListPagination from '../components/ListPagination';
import { useTranslation } from '../i18n';

const { Paragraph, Text, Title } = Typography;

interface UserFormValues {
  username: string;
  email: string;
  password?: string;
}

const getInitials = (username: string) => {
  const parts = username
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (parts.length > 1) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return username.slice(0, 2).toUpperCase();
};

function Users() {
  const { t } = useTranslation();
  const [form] = Form.useForm<UserFormValues>();
  const [messageApi, messageContext] = message.useMessage();
  const [users, setUsers] = useState<User[]>([]);
  const [cursors, setCursors] = useState<string[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [listRevision, setListRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const cursor = cursors.at(-1);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    setNextCursor(null);

    getUsers({ cursor, signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setUsers(result.items);
        setNextCursor(result.nextCursor);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setUsers([]);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [cursor, listRevision]);

  const openCreateModal = () => {
    form.resetFields();
    setModalOpen(true);
  };

  const saveUser = async (values: UserFormValues) => {
    setSaving(true);

    try {
      const input: CreateUserInput = {
        username: values.username,
        email: values.email,
        password: values.password!,
      };
      await createUser(input);
      setCursors([]);
      setListRevision((revision) => revision + 1);
      messageApi.success(t('users.message.created'));

      setModalOpen(false);
      form.resetFields();
    } catch {
      messageApi.error(t('users.message.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const removeUser = async (user: User) => {
    setDeletingUserId(user.id);

    try {
      await deleteUser(user.id);
      setUsers((currentUsers) => currentUsers.filter((currentUser) => currentUser.id !== user.id));
      if (users.length === 1) setCursors((history) => history.slice(0, -1));
      setListRevision((revision) => revision + 1);
      messageApi.success(t('users.message.deleted'));
    } catch {
      messageApi.error(t('users.message.deleteError'));
    } finally {
      setDeletingUserId(null);
    }
  };

  const columns: TableColumnsType<User> = [
    {
      title: t('users.fields.username'),
      dataIndex: 'username',
      key: 'username',
      render: (username: string) => (
        <div className="user-table-name">
          <Avatar className="user-avatar">{getInitials(username)}</Avatar>
          <Text strong>{username}</Text>
        </div>
      ),
    },
    {
      title: t('users.fields.email'),
      dataIndex: 'email',
      key: 'email',
      render: (email: string) => <Text type="secondary">{email}</Text>,
    },
    {
      title: t('users.fields.actions'),
      key: 'actions',
      align: 'right',
      render: (_, user) => (
        <Popconfirm
          placement="topRight"
          title={t('users.deleteConfirm.title')}
          description={t('users.deleteConfirm.description', { name: user.username })}
          okText={t('users.deleteConfirm.confirm')}
          cancelText={t('users.deleteConfirm.cancel')}
          okButtonProps={{ danger: true }}
          onConfirm={() => removeUser(user)}>
          <Button
            danger
            aria-label={t('users.delete')}
            title={t('users.delete')}
            icon={<DeleteOutlined />}
            loading={deletingUserId === user.id}
          />
        </Popconfirm>
      ),
    },
  ];

  return (
    <section className="workspace-page users-page">
      {messageContext}
      <div className="users-heading-row">
        <div className="page-heading">
          <Title level={2}>{t('users.title')}</Title>
          <Paragraph>{t('users.description')}</Paragraph>
        </div>
        <Button type="primary" size="large" icon={<PlusOutlined />} onClick={openCreateModal}>
          {t('users.add')}
        </Button>
      </div>

      {loadError && <Alert showIcon type="error" message={t('users.loadError')} className="users-alert" />}

      <Table<User>
        className="users-table"
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={users}
        locale={{ emptyText: <Empty description={t('users.empty')} /> }}
        pagination={false}
        scroll={{ x: 680 }}
      />

      <ListPagination
        label={t('users.pagination.label')}
        page={cursors.length + 1}
        hasNext={Boolean(nextCursor)}
        disabled={loading || saving || deletingUserId !== null}
        onPrevious={() => setCursors((history) => history.slice(0, -1))}
        onNext={() => {
          if (nextCursor) setCursors((history) => [...history, nextCursor]);
        }}
      />

      <Modal
        destroyOnHidden
        open={modalOpen}
        title={t('users.modal.createTitle')}
        okText={t('users.modal.save')}
        cancelText={t('users.modal.cancel')}
        confirmLoading={saving}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}>
        <Form<UserFormValues> form={form} layout="vertical" requiredMark={false} onFinish={saveUser}>
          <Form.Item
            label={t('users.fields.username')}
            name="username"
            rules={[{ required: true, message: t('users.validation.username') }]}>
            <Input autoComplete="off" />
          </Form.Item>
          <Form.Item
            label={t('users.fields.email')}
            name="email"
            rules={[
              { required: true, message: t('users.validation.email') },
              { type: 'email', message: t('users.validation.emailInvalid') },
            ]}>
            <Input type="email" autoComplete="off" />
          </Form.Item>
          <Form.Item
            label={t('users.fields.password')}
            name="password"
            rules={[{ required: true, message: t('users.validation.password') }]}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}

export default Users;
