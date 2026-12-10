import { RewardBatchDetailClient } from "./client"

export const dynamic = "force-dynamic"

export default async function RewardBatchDetailPage(props: {
  params: Promise<{ id: string }>
}) {
  const { id } = await props.params
  return <RewardBatchDetailClient batchId={id} />
}
