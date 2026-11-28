import { ClassCardsSkeleton } from "./class-cards-skeleton";
import { ClassesScreenSkeleton } from "./classes-screen-skeleton";
import { ClassPageSkeleton } from "./[classId]/class-page-skeleton";
import { MyDoubtsSkeleton } from "./[classId]/doubts/my-doubts-skeleton";
import { LectureSkeleton } from "./[classId]/lectures/[lectureId]/lecture-skeleton";

export default function ClassesLoading() {
  return (
    <ClassesScreenSkeleton
      skeletons={{
        home: <ClassCardsSkeleton />,
        classPage: <ClassPageSkeleton />,
        lecture: <LectureSkeleton />,
        doubts: <MyDoubtsSkeleton />,
      }}
    />
  );
}
