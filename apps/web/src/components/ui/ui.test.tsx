import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { Badge, StatusBadge } from './badge';
import { Breadcrumbs } from './breadcrumbs';
import { Button } from './button';
import { EmptyState } from './empty-state';
import { Input } from './field';
import { Pagination, pageList } from './pagination';
import { PriceTag } from './price-tag';
import { QuantityStepper } from './quantity-stepper';
import { RatingStars } from './rating-stars';
import { Stepper } from './stepper';
import { orderStatus } from '@/lib/status';

describe('Button', () => {
  it('renders an accessible button and handles clicks', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Add to cart</Button>);
    const btn = screen.getByRole('button', { name: 'Add to cart' });
    expect(btn).toHaveAttribute('type', 'button');
    await userEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
  it('shows loading state as busy + disabled', () => {
    render(<Button loading>Save</Button>);
    const btn = screen.getByRole('button', { name: /save/i });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
  });
  it('can render a link via asChild', () => {
    render(
      <Button asChild>
        <a href="/checkout">Checkout</a>
      </Button>,
    );
    expect(screen.getByRole('link', { name: 'Checkout' })).toHaveAttribute('href', '/checkout');
  });
});

describe('PriceTag', () => {
  it('renders regular price', () => {
    render(<PriceTag priceCents={1800} />);
    expect(screen.getByText('$18.00')).toBeInTheDocument();
  });
  it('renders sale with screen-reader labels and discount badge', () => {
    render(<PriceTag priceCents={1800} compareAtCents={2400} showBadge />);
    expect(screen.getByText('Sale price', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Original price', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('$24.00').tagName).toBe('S');
    expect(screen.getByText('−25%')).toBeInTheDocument();
  });
  it('shows a From prefix for ranges', () => {
    render(<PriceTag priceCents={1200} from />);
    expect(screen.getByText('From')).toBeInTheDocument();
  });
});

describe('RatingStars', () => {
  it('exposes the rating as an image label', () => {
    render(<RatingStars value={4.62} count={128} />);
    expect(screen.getByRole('img', { name: 'Rated 4.6 out of 5, 128 reviews' })).toBeInTheDocument();
  });
  it('shows "No reviews yet" for zero count', () => {
    render(<RatingStars value={0} count={0} />);
    expect(screen.getByText('No reviews yet')).toBeInTheDocument();
  });
});

describe('Pagination', () => {
  it('builds an ellipsised page list', () => {
    expect(pageList(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageList(5, 52)).toEqual([1, 'gap', 4, 5, 6, 'gap', 52]);
    expect(pageList(1, 10)).toEqual([1, 2, 'gap', 10]);
  });
  it('renders link mode with current page and summary', () => {
    render(<Pagination page={2} totalPages={3} total={60} limit={24} hrefFor={(p) => `/shop?page=${p}`} />);
    expect(screen.getByText('Showing 25–48 of 60')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute('href', '/shop?page=3');
  });
  it('calls onPageChange in button mode', async () => {
    const onPageChange = vi.fn();
    render(<Pagination page={1} totalPages={3} onPageChange={onPageChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});

describe('Input', () => {
  it('links label, error and aria-invalid', () => {
    render(<Input label="Email" error="Enter your email." />);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter your email.');
  });
});

describe('QuantityStepper', () => {
  it('increments, decrements and respects max', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<QuantityStepper value={1} onChange={onChange} max={2} />);
    expect(screen.getByRole('button', { name: 'Decrease quantity' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    expect(onChange).toHaveBeenCalledWith(2);
    rerender(<QuantityStepper value={2} onChange={onChange} max={2} />);
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled();
  });
});

describe('misc primitives', () => {
  it('Badge/StatusBadge render status copy', () => {
    render(
      <>
        <Badge variant="sale">Sale</Badge>
        <StatusBadge entry={orderStatus.PENDING_PAYMENT} />
      </>,
    );
    expect(screen.getByText('Awaiting payment')).toBeInTheDocument();
  });
  it('Breadcrumbs marks the current page', () => {
    render(<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Table Olives' }]} />);
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    expect(screen.getByText('Table Olives')).toHaveAttribute('aria-current', 'page');
  });
  it('Stepper marks the current step', () => {
    render(
      <Stepper
        steps={[
          { label: 'Address', state: 'complete' },
          { label: 'Shipping & review', state: 'current' },
          { label: 'Payment', state: 'upcoming' },
        ]}
      />,
    );
    expect(screen.getByText('Step 2 of 3 · Shipping & review')).toBeInTheDocument();
    expect(document.querySelector('[aria-current="step"]')).toHaveTextContent('Shipping & review');
  });
  it('EmptyState renders title, body and action', () => {
    render(<EmptyState title="Your cart is empty" description="Fresh harvests are waiting." action={<button type="button">Shop</button>} />);
    expect(screen.getByRole('heading', { name: 'Your cart is empty' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Shop' })).toBeInTheDocument();
  });
});
