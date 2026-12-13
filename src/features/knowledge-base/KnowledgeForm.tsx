import { Alert, Form, Input, Modal, Select } from 'antd'
import { useMutation, useQuery } from '@tanstack/react-query'
import { knowledgeApi, type KnowledgeInput } from './knowledge.api'
import { QueryFeedback } from '../../shared/ui/QueryFeedback'
import { OverviewError } from '../disease-management/components/IssueDetailDrawer'

export function KnowledgeForm({ id, onClose, onSaved }: { id?: number; onClose: () => void; onSaved: () => void }) {
  const [form] = Form.useForm<KnowledgeInput>()
  const detail = useQuery({ queryKey: ['knowledge-detail', id], queryFn: () => knowledgeApi.detail(id!), enabled: id != null, retry: false })
  const save = useMutation({ mutationFn: (input: KnowledgeInput) => knowledgeApi.save(input, id), onSuccess: onSaved })
  const data = detail.data
  return <Modal open title={id == null ? 'Thêm cẩm nang xử lý' : 'Cập nhật cẩm nang xử lý'} onCancel={onClose} onOk={() => form.submit()} okText={id == null ? 'Thêm cẩm nang xử lý' : 'Cập nhật cẩm nang xử lý'} cancelText="Hủy" confirmLoading={save.isPending} okButtonProps={{ disabled: id != null && !detail.isSuccess }} destroyOnHidden>
    {id != null && <QueryFeedback query={detail} />}
    {save.isError && <OverviewError error={save.error} retry={() => form.submit()} />}
    {data?.approval_status === 'APPROVED' && <Alert type="warning" showIcon title="Cập nhật sẽ đưa cẩm nang xử lý về trạng thái Chờ duyệt." />}
    {(id == null || data) && <Form key={id ?? 'new'} form={form} layout="vertical" initialValues={data ? { issueType: data.issue_type, problemTitle: data.problem_title, problemDescription: data.problem_description ?? '', keywords: data.keywords ?? [], diagnosis: data.diagnosis ?? '', solution: data.solution, severity: data.severity ?? undefined } : { keywords: [] }} onFinish={input => save.mutate({ ...input, issueType: input.issueType.trim(), problemTitle: input.problemTitle.trim(), solution: input.solution.trim(), keywords: [...new Set((input.keywords ?? []).map(k => k.trim()).filter(Boolean))] })}>
      <Form.Item name="issueType" label="Loại vấn đề" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập loại vấn đề' }]}><Input /></Form.Item>
      <Form.Item name="problemTitle" label="Tiêu đề vấn đề" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tiêu đề' }]}><Input /></Form.Item>
      <Form.Item name="problemDescription" label="Mô tả vấn đề"><Input.TextArea rows={3} /></Form.Item>
      <Form.Item name="keywords" label="Từ khóa"><Select mode="tags" tokenSeparators={[',']} open={false} /></Form.Item>
      <Form.Item name="diagnosis" label="Chẩn đoán"><Input.TextArea rows={3} /></Form.Item>
      <Form.Item name="solution" label="Giải pháp" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập giải pháp' }]}><Input.TextArea rows={4} /></Form.Item>
      <Form.Item name="severity" label="Mức độ"><Select allowClear options={[{ value: 'LOW', label: 'Thấp' }, { value: 'MEDIUM', label: 'Trung bình' }, { value: 'HIGH', label: 'Cao' }]} /></Form.Item>
    </Form>}
  </Modal>
}
