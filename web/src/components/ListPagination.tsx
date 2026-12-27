import { Button, Typography } from 'antd';
import { useTranslation } from '../i18n';

interface ListPaginationProps {
  label: string;
  page: number;
  hasNext: boolean;
  disabled: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

export default function ListPagination({ label, page, hasNext, disabled, onPrevious, onNext }: ListPaginationProps) {
  const { t } = useTranslation();
  if (page === 1 && !hasNext) return null;

  return (
    <nav className="list-pagination" aria-label={label}>
      <Button disabled={disabled || page === 1} onClick={onPrevious}>
        {t('pagination.previous')}
      </Button>
      <Typography.Text type="secondary" aria-live="polite">
        {t('pagination.page', { page })}
      </Typography.Text>
      <Button disabled={disabled || !hasNext} onClick={onNext}>
        {t('pagination.next')}
      </Button>
    </nav>
  );
}
