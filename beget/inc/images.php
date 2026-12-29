<?php
declare(strict_types=1);

const IMAGE_WIDTHS = [480, 800, 1400];
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

function normalize_uploaded_files(string $field = 'photos'): array
{
    if (!isset($_FILES[$field])) return [];

    $files = $_FILES[$field];
    if (!is_array($files['name'])) {
        return [[
            'name' => (string) $files['name'],
            'tmp_name' => (string) $files['tmp_name'],
            'error' => (int) $files['error'],
            'size' => (int) $files['size'],
        ]];
    }

    $result = [];
    foreach ($files['name'] as $index => $name) {
        $result[] = [
            'name' => (string) $name,
            'tmp_name' => (string) ($files['tmp_name'][$index] ?? ''),
            'error' => (int) ($files['error'][$index] ?? UPLOAD_ERR_NO_FILE),
            'size' => (int) ($files['size'][$index] ?? 0),
        ];
    }
    return $result;
}

function process_uploaded_photos(array $files): array
{
    if (count($files) === 0) return [];
    if (count($files) > MAX_PRODUCT_IMAGES) {
        throw new UserError('Можно добавить не больше ' . MAX_PRODUCT_IMAGES . ' фото.');
    }

    if (!function_exists('imagewebp')) {
        throw new RuntimeException('На хостинге не включено расширение GD с поддержкой WebP.');
    }

    @set_time_limit(180);
    @ini_set('memory_limit', '256M');

    $processed = [];
    try {
        foreach ($files as $file) {
            if ($file['error'] !== UPLOAD_ERR_OK) {
                throw new UserError(upload_error_message($file['error']));
            }
            if ($file['size'] > MAX_UPLOAD_BYTES) {
                throw new UserError('Фото слишком большое. Выберите фото поменьше.');
            }
            if (!is_uploaded_file($file['tmp_name']) && !(defined('APP_TEST') && APP_TEST)) {
                throw new UserError('Не получилось загрузить фото. Попробуйте ещё раз.');
            }

            $base = random_hex(16);
            try {
                create_image_set_from_file($file['tmp_name'], $base);
            } catch (Throwable $error) {
                remove_image_files($base);
                if ($error instanceof UserError) throw $error;
                error_log('Image processing error: ' . $error->getMessage());
                throw new UserError('Не удалось обработать фото. Попробуйте выбрать другое фото.');
            }
            $processed[] = $base;
        }
    } catch (Throwable $error) {
        foreach ($processed as $base) remove_image_files($base);
        throw $error;
    }

    return $processed;
}

function create_image_set_from_file(string $tmpPath, string $base): void
{
    $data = file_get_contents($tmpPath);
    if ($data === false || $data === '') {
        throw new UserError('Не получилось открыть фото. Попробуйте выбрать другое.');
    }

    $info = @getimagesizefromstring($data);
    if (!$info || empty($info[0]) || empty($info[1])) {
        throw new UserError('Не удалось открыть фото. Попробуйте выбрать другое.');
    }

    $width = (int) $info[0];
    $height = (int) $info[1];
    if ($width * $height > 30_000_000) {
        throw new UserError('Фото слишком большое по размеру. Выберите фото поменьше.');
    }

    $source = @imagecreatefromstring($data);
    if (!$source) {
        throw new UserError('Не удалось открыть фото. Попробуйте выбрать другое.');
    }

    try {
        foreach (IMAGE_WIDTHS as $target) {
            $scale = min(1, $target / max($width, $height));
            $dstWidth = max(1, (int) round($width * $scale));
            $dstHeight = max(1, (int) round($height * $scale));

            $destination = imagecreatetruecolor($dstWidth, $dstHeight);
            if (!$destination) throw new RuntimeException('Не удалось создать изображение.');

            $white = imagecolorallocate($destination, 255, 255, 255);
            imagefilledrectangle($destination, 0, 0, $dstWidth - 1, $dstHeight - 1, $white);
            imagecopyresampled(
                $destination,
                $source,
                0,
                0,
                0,
                0,
                $dstWidth,
                $dstHeight,
                $width,
                $height
            );

            $path = MEDIA_DIR . '/' . $base . '-' . $target . '.webp';
            $quality = $target === 1400 ? 84 : 80;
            if (!imagewebp($destination, $path, $quality)) {
                imagedestroy($destination);
                throw new RuntimeException('Не удалось сохранить фото.');
            }
            imagedestroy($destination);
        }
    } finally {
        imagedestroy($source);
    }
}

function remove_image_files(string $base): void
{
    if (!preg_match('/^[a-f0-9]{32}$/', $base)) return;
    foreach (IMAGE_WIDTHS as $width) {
        $path = MEDIA_DIR . '/' . $base . '-' . $width . '.webp';
        if (is_file($path)) @unlink($path);
    }
}

function image_url(string $base, int $width = 800): string
{
    return '/media/' . $base . '-' . $width . '.webp';
}
