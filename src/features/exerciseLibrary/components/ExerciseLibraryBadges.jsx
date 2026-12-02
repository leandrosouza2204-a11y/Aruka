export default function ExerciseLibraryBadges({ exercise }) {
  return (
    <>
      <span className={`status-badge ${exercise.origem === "personal" ? "status-badge-info" : "status-badge-success"}`}>
        {exercise.origemLabel}
      </span>
      <span className="exercise-library-media-label">
        {exercise.midia.type === "uploaded_video" ? "Vídeo" : exercise.midia.type === "youtube" ? "YouTube" : "Sem mídia"}
      </span>
    </>
  );
}
