import base64,json,math
from pathlib import Path
from materials import MaterialStore,_Record

def _load_profile(profile_id,machine_type,path=None,default_filename=None):
    try:
        source=Path(path) if path is not None else Path(__file__).parent/'profiles'/default_filename
        with source.open('rb') as f:data=f.read(65537)
        if len(data)>65536:raise ValueError()
        return _parse_profile(json.loads(data),profile_id,machine_type)
    except (OSError,ValueError,TypeError,KeyError,UnicodeError,OverflowError,RecursionError):
        raise ValueError(f'Bundled {profile_id} profile is unavailable or invalid') from None

def _parse_profile(p,profile_id,machine_type):
    try:
        if machine_type==19:
            from xtra_profile import metadata
            metadata(p)
        if (p['schemaVersion']!=1 or p['profileId']!=profile_id or p['machine']!=machine_type or p['protocol']!='joy-v1' or p['transport']!='BluetoothSPP' or p['capabilities'].get('cuts') is not False):raise ValueError()
        values=p['initializationRecords']
        if not isinstance(values,list) or not 1<=len(values)<=32:raise ValueError()
        records=[]
        for r in values:
            if r['machineType']!=machine_type:raise ValueError()
            lower,upper=r['lower'],r['upper']
            if any(type(x) not in (int,float) or not math.isfinite(x) for x in [lower,upper]) or not 0<=lower<upper:raise ValueError()
            if any(type(r[k]) is not bool for k in ['odd','reverse','mix']):raise ValueError()
            raw=base64.b64decode(r['rawBase64'],validate=True)
            if len(raw)!=64 or base64.b64encode(raw).decode()!=r['rawBase64']:raise ValueError()
            if any(lower<old.upper and upper>old.lower for old in records):raise ValueError()
            records.append(_Record(machine_type,lower,upper,r['odd'],r['reverse'],r['mix'],raw))
        return MaterialStore(records)
    except (ValueError,TypeError,KeyError,AttributeError,OverflowError):raise ValueError(f'Bundled {profile_id} profile is unavailable or invalid') from None

def load_joy_profile(path=None):
    """Load only the versioned original-Joy compatibility pack; never a cache."""
    return _load_profile('cricut-joy',12,path,'cricut-joy.json')

def load_xtra_profile(path=None):
    """Load the Joy Xtra compatibility pack; never a cache."""
    return _load_profile('cricut-joy-xtra',19,path,'cricut-joy-xtra.json')
