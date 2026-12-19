"""Offline Xtra metadata checks. No transport, credentials or motion API."""
import json
import math
from pathlib import Path

SOURCE = Path(__file__).parent / 'profiles/cricut-joy-xtra.json'


def metadata(profile):
    expected = dict(schemaVersion=1, profileId='cricut-joy-xtra', machine=19,
                    protocol='joy-v1', transport='BluetoothSPP', experimental=True,
                    capabilities=dict(status=True, readonly=True, matControl=False, cuts=False))
    for key, value in expected.items():
        if json.dumps(profile[key], sort_keys=True) != json.dumps(value, sort_keys=True):
            raise ValueError('Invalid Xtra metadata')
    records = profile['initializationRecords']
    if not isinstance(records, list) or not 1 <= len(records) <= 32:
        raise ValueError('Invalid catalogue')
    ranges = []
    for record in records:
        low, high = record['lower'], record['upper']
        if (record['machineType'] != 19 or
                not all(type(v) in (float, int) and math.isfinite(v) for v in (low, high)) or
                not 0 <= low < high or
                any(low < r['upper'] and high > r['lower'] for r in ranges)):
            raise ValueError('Invalid range')
        ranges.append(dict(machineType=19, lower=low, upper=high))
    return dict(**expected, initializationRecords=ranges)


def check(profile, selector):
    try:
        from device_profile import _parse_profile
        _parse_profile(profile, 'cricut-joy-xtra', 19)
        ranges = profile['initializationRecords']
    except (ValueError, KeyError, TypeError, OverflowError):
        return 'invalid-profile'
    if selector is None:
        return 'firmware-required'
    if type(selector) not in (int, float) or not math.isfinite(selector) or selector < 0:
        return 'invalid-selector'
    if not any(r['lower'] < selector < r['upper'] for r in ranges):
        return 'firmware-mismatch'
    return 'ready'


def preflight(args):
    try:
        selector = float(args[0]) if args else None
    except ValueError:
        return 'invalid-selector'
    try:
        with SOURCE.open('rb') as stream:
            data = stream.read(65537)
        if len(data) > 65536:
            return 'invalid-profile'
        return check(json.loads(data), selector)
    except FileNotFoundError:
        return 'profile-missing'
    except (ValueError, OSError, RecursionError):
        return 'invalid-profile'
