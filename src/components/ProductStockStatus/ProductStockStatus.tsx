import styles from './ProductStockStatus.module.css';

interface ProductStockStatusProps {
  stock: number;
  className?: string;
  align?: 'left' | 'right' | 'center';
}

export default function ProductStockStatus({
  className = '',
  align = 'right',
}: ProductStockStatusProps) {
  return (
    <span className={`${styles.stockStatus} ${styles[align]} ${className}`.trim()}>
      <span className={styles.inStock}>In stock</span>
    </span>
  );
}
