TIER={'bronze':(1,'a8551c','f0a05e'),'silver':(2,'8b97a8','eef3f8'),'gold':(3,'d98a06','ffdc5c'),'platinum':(4,'1f9c95','86f5e6'),'diamond':(5,'1f52f0','7fb0ff'),'master':(6,'7a22e0','d08bff')}
_A='mark:logo comet star crown trophy swords skull:kill v1:1v1 v2:2v2 v3:3v3 one:1 two:2 three:3 bronze silver gold platinum diamond master hard map pin mic headset:support ticket rules shield:staff gift alert gear:settings check:yes cross:no'
_B='f1key:f1 download link megaphone:news refresh:update ranks podium:leaderboard crosshair:aim vote calendar:event bracket:tournament flag:report gavel:ban_hammer pen boost roles bulb:idea allies:partners clip question note:music lock door:join terminal:bot levelup party bell folder queue'
_C='heart fire bolt diamond:gem cart coin user adduser:add_user ban mute sound play camera live search pinned eye key home edit trash hourglass:wait stats info chat controller car badge:sheriff medal versus:vs arrow loading'
def _p(s):
    out=[]
    for x in s.split(): k,_,n=x.partition(':'); out.append(('hp_'+(n or k),k))
    return out
NAMES=_p(_A)+_p(_B)+[(n,'gemicon' if k=='diamond' else k) for n,k in _p(_C)]
