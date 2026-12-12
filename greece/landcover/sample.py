"""Rebuild a 1/300-degree sampled grid of ESA WorldCover v200 (2021)."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import rasterio


def sample(origin):
    lat, lon = origin
    if origin == (33, 18):  # Tile absent in WorldCover index, open sea. Leave no-data.
        return np.zeros((900, 900), dtype=np.uint8)
    link = f"https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N{lat:02d}E{lon:03d}_Map.tif"
    with rasterio.Env(
        GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
        GDAL_HTTP_MAX_RETRY=3,
        GDAL_HTTP_RETRY_DELAY=2,
    ):
        with rasterio.open("/vsicurl/" + link) as src:
            assert src.width == src.height == 36000
            print(origin, src.overviews(1), flush=True)
            data = src.read(1, out_shape=(900, 900))
            print(origin, np.unique(data), flush=True)
            return data


if __name__ == "__main__":
    with ThreadPoolExecutor(4) as pool:
        a = list(pool.map(sample, [(y, x) for y in (39, 36, 33) for x in (18, 21, 24, 27)]))
    data = np.block([a[:4], a[4:8], a[8:]])[:2400, 300:]
    assert data.shape == (2400, 3300)
    np.savez_compressed(Path(__file__).with_name("esa2021.npz"), cover=data)
