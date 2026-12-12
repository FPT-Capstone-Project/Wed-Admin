import { Form, InputNumber, Typography } from 'antd'

interface FloorGridSizeFieldsProps {
  minRows?: number
  minColumns?: number
}

export function FloorGridSizeFields({ minRows = 1, minColumns = 1 }: FloorGridSizeFieldsProps) {
  const form = Form.useFormInstance()
  const rows = Form.useWatch<number | null>('total_rows', form)
  const columns = Form.useWatch<number | null>('total_columns', form)
  return <>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16 }}>
      <Form.Item name="total_rows" label="Số hàng" dependencies={['total_columns']} rules={[
        { required: true, type: 'integer', min: minRows, max: 10000, message: `Số hàng phải là số nguyên từ ${minRows} đến 10.000.` },
        { validator: (_, value: number) => value * (columns ?? 0) > 10000
          ? Promise.reject(new Error('Mỗi tầng hỗ trợ tối đa 10.000 khay.')) : Promise.resolve() },
      ]}>
        <InputNumber min={minRows} max={10000} style={{ width: '100%' }} />
      </Form.Item>
      <Form.Item name="total_columns" label="Số cột" rules={[
        { required: true, type: 'integer', min: minColumns, max: 10000, message: `Số cột phải là số nguyên từ ${minColumns} đến 10.000.` },
      ]}>
        <InputNumber min={minColumns} max={10000} style={{ width: '100%' }} />
      </Form.Item>
    </div>
    <Typography.Paragraph type="secondary" aria-live="polite">
      {rows ?? '—'} hàng × {columns ?? '—'} cột = {rows && columns ? (rows * columns).toLocaleString('vi-VN') : '—'} khay
    </Typography.Paragraph>
  </>
}
