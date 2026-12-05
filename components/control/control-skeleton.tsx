import { Skeleton } from "@/components/ui/skeleton";

export function ControlSkeleton() {
  return (
    <div className="grid flex-1 gap-4 p-4 md:p-6 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-16" />
        <Skeleton className="h-72" />
        <Skeleton className="h-40" />
      </div>
      <Skeleton className="h-[560px]" />
    </div>
  );
}
