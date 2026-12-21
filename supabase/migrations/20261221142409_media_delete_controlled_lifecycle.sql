-- Permite retirar multimedia sin dejar un permiso de borrado general en el bucket.
-- Un propietario puede borrar únicamente objetos propios que ya no estén referenciados.
-- Un administrador puede borrar objetos huérfanos o multimedia de publicaciones eliminadas,
-- siempre que ningún aviso activo o no eliminado siga usando el mismo archivo.

DROP POLICY IF EXISTS "media_delete_controlled_lifecycle" ON storage.objects;

CREATE POLICY "media_delete_controlled_lifecycle"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  objects.bucket_id = 'media'
  AND COALESCE(array_length(storage.foldername(objects.name), 1), 0) = 3
  AND (storage.foldername(objects.name))[1] = 'avisos'
  AND (
    (
      (storage.foldername(objects.name))[2] = (SELECT auth.uid())::text
      AND NOT EXISTS (
        SELECT 1
        FROM public.avisos AS a
        WHERE
          right(split_part(COALESCE(a.imagen_url, ''), '?', 1), char_length(objects.name)) = objects.name
          OR right(split_part(COALESCE(a.video_url, ''), '?', 1), char_length(objects.name)) = objects.name
      )
    )
    OR
    (
      (SELECT private.es_admin())
      AND NOT EXISTS (
        SELECT 1
        FROM public.avisos AS a
        WHERE
          right(split_part(COALESCE(a.imagen_url, ''), '?', 1), char_length(objects.name)) = objects.name
          OR right(split_part(COALESCE(a.video_url, ''), '?', 1), char_length(objects.name)) = objects.name
      )
    )
    OR
    (
      EXISTS (
        SELECT 1
        FROM public.avisos AS a
        WHERE
          a.status = 'eliminado'
          AND (
            a.created_by = (SELECT auth.uid())
            OR (SELECT private.es_admin())
          )
          AND (
            right(split_part(COALESCE(a.imagen_url, ''), '?', 1), char_length(objects.name)) = objects.name
            OR right(split_part(COALESCE(a.video_url, ''), '?', 1), char_length(objects.name)) = objects.name
          )
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.avisos AS aviso_vigente
        WHERE
          aviso_vigente.status IS DISTINCT FROM 'eliminado'
          AND (
            right(split_part(COALESCE(aviso_vigente.imagen_url, ''), '?', 1), char_length(objects.name)) = objects.name
            OR right(split_part(COALESCE(aviso_vigente.video_url, ''), '?', 1), char_length(objects.name)) = objects.name
          )
      )
    )
  )
);
