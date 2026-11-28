import { ClassChromeSkeleton } from "./[classId]/class-chrome-skeleton";
import { ClassPageSkeleton } from "./[classId]/class-page-skeleton";
import { LectureSkeleton } from "./[classId]/lectures/[lectureId]/lecture-skeleton";
import { RecordSkeleton } from "./[classId]/record/record-skeleton";
import { NewClassSkeleton } from "./new/new-class-skeleton";
import { TeacherHomeSkeleton } from "./teacher-home-skeleton";
import { TeachScreenSkeleton } from "./teach-screen-skeleton";

export default function TeachLoading() {
  return (
    <TeachScreenSkeleton
      skeletons={{
        home: <TeacherHomeSkeleton />,
        newClass: <NewClassSkeleton />,
        classPage: (
          <ClassChromeSkeleton>
            <ClassPageSkeleton />
          </ClassChromeSkeleton>
        ),
        lecture: (
          <ClassChromeSkeleton>
            <LectureSkeleton />
          </ClassChromeSkeleton>
        ),
        record: (
          <ClassChromeSkeleton>
            <RecordSkeleton />
          </ClassChromeSkeleton>
        ),
      }}
    />
  );
}
