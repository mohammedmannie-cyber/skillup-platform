const accessTokenExports = (() => {
    // Agora AccessToken2 is embedded here so the Edge Function's token builder
    // has no undeployed relative-file dependency.
    const module = { exports: {} }
    const exports = module.exports
    var crypto = require('crypto')
    const zlib = require('zlib')
    const VERSION_LENGTH = 3
    
    // Returns the Token007 version prefix.
    const getVersion = () => {
        return '007'
    }
    
    // Returns whether a value is a 32-character hexadecimal identifier.
    const isUuid = value => {
        return value !== null && typeof value !== 'undefined' && /^[0-9a-fA-F]{32}$/.test(value.toString())
    }
    
    // Represents the common service type and privilege payload.
    class Service {
        // Creates a service with the specified numeric type.
        constructor(service_type) {
            this.__type = service_type
            this.__privileges = {}
        }
    
        // Serializes the numeric service type.
        __pack_type() {
            let buf = new ByteBuf()
            buf.putUint16(this.__type)
            return buf.pack()
        }
    
        // Serializes the service privilege map.
        __pack_privileges() {
            let buf = new ByteBuf()
            buf.putTreeMapUInt32(this.__privileges)
            return buf.pack()
        }
    
        // Returns the numeric service type.
        service_type() {
            return this.__type
        }
    
        // Adds or updates a service privilege expiration timestamp.
        add_privilege(privilege, expire) {
            this.__privileges[privilege] = expire
        }
    
        // Serializes the service type and privileges.
        pack() {
            return Buffer.concat([this.__pack_type(), this.__pack_privileges()])
        }
    
        // Deserializes service privileges after the type has been consumed.
        unpack(buffer) {
            let bufReader = new ReadByteBuf(buffer)
            this.__privileges = bufReader.getTreeMapUInt32()
            return bufReader
        }
    }
    
    const kRtcServiceType = 1
    
    // Represents an RTC service payload.
    class ServiceRtc extends Service {
        // Creates an RTC service for a channel and user ID.
        constructor(channel_name, uid) {
            super(kRtcServiceType)
            this.__channel_name = channel_name
            this.__uid = uid === 0 ? '' : `${uid}`
        }
    
        // Serializes the RTC service payload.
        pack() {
            let buffer = new ByteBuf()
            buffer.putString(this.__channel_name).putString(this.__uid)
            return Buffer.concat([super.pack(), buffer.pack()])
        }
    
        // Deserializes the RTC service payload.
        unpack(buffer) {
            let bufReader = super.unpack(buffer)
            this.__channel_name = bufReader.getString()
            this.__uid = bufReader.getString()
            return bufReader
        }
    }
    
    ServiceRtc.kPrivilegeJoinChannel = 1
    ServiceRtc.kPrivilegePublishAudioStream = 2
    ServiceRtc.kPrivilegePublishVideoStream = 3
    ServiceRtc.kPrivilegePublishDataStream = 4
    
    const kRtmServiceType = 2
    
    // Represents an RTM service payload.
    class ServiceRtm extends Service {
        // Creates an RTM service for a user ID.
        constructor(user_id) {
            super(kRtmServiceType)
            this.__user_id = user_id || ''
        }
    
        // Serializes the RTM service payload.
        pack() {
            let buffer = new ByteBuf()
            buffer.putString(this.__user_id)
            return Buffer.concat([super.pack(), buffer.pack()])
        }
    
        // Deserializes the RTM service payload.
        unpack(buffer) {
            let bufReader = super.unpack(buffer)
            this.__user_id = bufReader.getString()
            return bufReader
        }
    }
    
    ServiceRtm.kPrivilegeLogin = 1
    
    const kStreamingServiceType = 3
    
    // Represents a Streaming service payload.
    class ServiceStreaming extends Service {
        // Creates a Streaming service for a channel and numeric user ID or string account.
        constructor(channelName = '', account = '') {
            super(kStreamingServiceType)
            this.__channel_name = channelName
            this.__account = account === 0 ? '' : `${account}`
        }
    
        // Serializes the Streaming service payload.
        pack() {
            const buffer = new ByteBuf().putString(this.__channel_name).putString(this.__account)
            return Buffer.concat([super.pack(), buffer.pack()])
        }
    
        // Deserializes the Streaming service payload.
        unpack(buffer) {
            const reader = super.unpack(buffer)
            this.__channel_name = reader.getString()
            this.__account = reader.getString()
            return reader
        }
    }
    
    ServiceStreaming.kPrivilegePublishMixStream = 1
    ServiceStreaming.kPrivilegePublishRawStream = 2
    
    const kFpaServiceType = 4
    
    // Represents an FPA service payload.
    class ServiceFpa extends Service {
        // Creates an FPA service.
        constructor() {
            super(kFpaServiceType)
        }
    
        // Serializes the FPA service payload.
        pack() {
            return super.pack()
        }
    
        // Deserializes the FPA service payload.
        unpack(buffer) {
            let bufReader = super.unpack(buffer)
            return bufReader
        }
    }
    
    ServiceFpa.kPrivilegeLogin = 1
    
    const kConvoAIServiceType = 9
    
    // Represents a ConvoAI service payload.
    class ServiceConvoAI extends Service {
        // Creates a ConvoAI service.
        constructor() {
            super(kConvoAIServiceType)
        }
    
        // Serializes the ConvoAI service payload.
        pack() {
            return super.pack()
        }
    
        // Deserializes the ConvoAI service payload.
        unpack(buffer) {
            return super.unpack(buffer)
        }
    }
    
    const kSttServiceType = 10
    
    // Represents an STT service payload.
    class ServiceStt extends Service {
        // Creates an STT service.
        constructor() {
            super(kSttServiceType)
        }
    
        // Serializes the STT service payload.
        pack() {
            return super.pack()
        }
    
        // Deserializes the STT service payload.
        unpack(buffer) {
            return super.unpack(buffer)
        }
    }
    
    const kChatServiceType = 5
    
    // Represents a Chat service payload.
    class ServiceChat extends Service {
        // Creates a Chat service for a user ID.
        constructor(user_id) {
            super(kChatServiceType)
            this.__user_id = user_id || ''
        }
    
        // Serializes the Chat service payload.
        pack() {
            let buffer = new ByteBuf()
            buffer.putString(this.__user_id)
            return Buffer.concat([super.pack(), buffer.pack()])
        }
    
        // Deserializes the Chat service payload.
        unpack(buffer) {
            let bufReader = super.unpack(buffer)
            this.__user_id = bufReader.getString()
            return bufReader
        }
    }
    
    ServiceChat.kPrivilegeUser = 1
    ServiceChat.kPrivilegeApp = 2
    
    const kFCdnServiceType = 6
    
    // Represents an FCDN service payload.
    class ServiceFCdn extends Service {
        // Creates an FCDN service for a channel and numeric user ID or string account.
        constructor(channelName = '', account = '') {
            super(kFCdnServiceType)
            this.__channel_name = channelName
            this.__account = account === 0 ? '' : `${account}`
        }
    
        // Serializes the FCDN service payload.
        pack() {
            const buffer = new ByteBuf().putString(this.__channel_name).putString(this.__account)
            return Buffer.concat([super.pack(), buffer.pack()])
        }
    
        // Deserializes the FCDN service payload.
        unpack(buffer) {
            const reader = super.unpack(buffer)
            this.__channel_name = reader.getString()
            this.__account = reader.getString()
            return reader
        }
    }
    
    ServiceFCdn.kPrivilegePublish = 1
    ServiceFCdn.kPrivilegePlay = 2
    
    const kApaasServiceType = 7
    
    // Represents an APaaS service payload.
    class ServiceApaas extends Service {
        // Creates an APaaS service for a room, user, and role.
        constructor(roomUuid, userUuid, role) {
            super(kApaasServiceType)
            this.__room_uuid = roomUuid || ''
            this.__user_uuid = userUuid || ''
            this.__role = role || -1
        }
    
        // Serializes the APaaS service payload.
        pack() {
            let buffer = new ByteBuf()
            buffer.putString(this.__room_uuid)
            buffer.putString(this.__user_uuid)
            buffer.putInt16(this.__role)
            return Buffer.concat([super.pack(), buffer.pack()])
        }
    
        // Deserializes the APaaS service payload.
        unpack(buffer) {
            let bufReader = super.unpack(buffer)
            this.__room_uuid = bufReader.getString()
            this.__user_uuid = bufReader.getString()
            this.__role = bufReader.getInt16()
            return bufReader
        }
    }
    
    ServiceApaas.PRIVILEGE_ROOM_USER = 1
    ServiceApaas.PRIVILEGE_USER = 2
    ServiceApaas.PRIVILEGE_APP = 3
    
    // Stores RTM2 resource-level permissions.
    class Rtm2Permissions {
        // Creates an empty RTM2 permission set.
        constructor() {
            this.details = {}
        }
    
        // Adds or replaces resources for a resource and permission type.
        add(resourceType, permissionType, resources) {
            if (!this.details[resourceType]) {
                this.details[resourceType] = {}
            }
            this.details[resourceType][permissionType] = Array.from(resources)
        }
    }
    
    Rtm2Permissions.kMessageChannels = 0
    Rtm2Permissions.kStreamChannels = 1
    Rtm2Permissions.kGroupChannels = 2
    Rtm2Permissions.kServerGroups = 3
    Rtm2Permissions.kUsers = 4
    Rtm2Permissions.kRead = 0
    Rtm2Permissions.kWrite = 1
    
    const kRtm2ServiceType = 8
    
    // Represents an RTM2 service payload.
    class ServiceRtm2 extends Service {
        // Creates an RTM2 service for a user and permission set.
        constructor(userId, permissions) {
            super(kRtm2ServiceType)
            this.__user_id = userId === 0 || userId == null ? '' : String(userId)
            this.__permissions = permissions || new Rtm2Permissions()
        }
    
        // Serializes the RTM2 service payload.
        pack() {
            const buffer = new ByteBuf().putString(this.__user_id)
            const resourceTypes = Object.keys(this.__permissions.details).map(Number).sort((left, right) => left - right)
            buffer.putUint16(resourceTypes.length)
            resourceTypes.forEach(resourceType => {
                const permissionMap = this.__permissions.details[resourceType]
                const permissionTypes = Object.keys(permissionMap).map(Number).sort((left, right) => left - right)
                buffer.putUint16(resourceType).putUint16(permissionTypes.length)
                permissionTypes.forEach(permissionType => {
                    const resources = permissionMap[permissionType]
                    buffer.putUint16(permissionType).putUint16(resources.length)
                    resources.forEach(resource => buffer.putString(resource))
                })
            })
            return Buffer.concat([super.pack(), buffer.pack()])
        }
    
        // Deserializes the RTM2 service payload.
        unpack(buffer) {
            const reader = super.unpack(buffer)
            this.__user_id = reader.getString()
            this.__permissions = new Rtm2Permissions()
            const resourceTypeCount = reader.getUint16()
            for (let i = 0; i < resourceTypeCount; i++) {
                const resourceType = reader.getUint16()
                const permissionCount = reader.getUint16()
                for (let j = 0; j < permissionCount; j++) {
                    const permissionType = reader.getUint16()
                    const resourceCount = reader.getUint16()
                    const resources = []
                    for (let k = 0; k < resourceCount; k++) {
                        resources.push(reader.getString().toString())
                    }
                    this.__permissions.add(resourceType, permissionType, resources)
                }
            }
            return reader
        }
    }
    
    ServiceRtm2.kPrivilegeLogin = 1
    
    // Builds, parses, and verifies Token007 tokens containing one or more services.
    class AccessToken2 {
        // Creates a token builder or an empty token parser.
        constructor(appId, appCertificate, issueTs, expire) {
            this.appId = appId
            this.appCertificate = appCertificate
            this.issueTs = issueTs || new Date().getTime() / 1000
            this.expire = expire
            // salt ranges in (1, 99999999)
            this.salt = Math.floor(Math.random() * 99999999) + 1
            this.services = []
            this.__signature = Buffer.alloc(0)
            this.__signing_info = Buffer.alloc(0)
            this.__parsed = false
        }
    
        // Derives the signing key with the stored or supplied App Certificate.
        __signing(appCertificate = this.appCertificate) {
            let signing = encodeHMac(new ByteBuf().putUint32(this.issueTs).pack(), appCertificate)
            signing = encodeHMac(new ByteBuf().putUint32(this.salt).pack(), signing)
            return signing
        }
    
        // Validates the fields required to build a token.
        __build_check() {
            const { appId, appCertificate, services } = this
            if (!isUuid(appId) || !isUuid(appCertificate)) {
                return false
            }
    
            if (services.length === 0) {
                return false
            }
            return true
        }
    
        // Returns services in stable type order while preserving duplicate insertion order.
        __services_for_packing() {
            return this.services
                .map((service, index) => ({ service, index }))
                .sort((left, right) => {
                    const typeDifference = left.service.service_type() - right.service.service_type()
                    return typeDifference || left.index - right.index
                })
                .map(entry => entry.service)
        }
    
        // Adds a service without replacing services of the same type.
        add_service(service) {
            this.services.push(service)
        }
    
        // Returns all services of the requested type in insertion or token order.
        getServices(serviceType) {
            return this.services.filter(service => service.service_type() === serviceType)
        }
    
        // Builds a Token007 token containing all added services.
        build() {
            if (!this.__build_check()) {
                return ''
            }
    
            let signing = this.__signing()
            const services = this.__services_for_packing()
            let signing_info = new ByteBuf()
                .putString(this.appId)
                .putUint32(this.issueTs)
                .putUint32(this.expire)
                .putUint32(this.salt)
                .putUint16(services.length)
                .pack()
            services.forEach(service => {
                signing_info = Buffer.concat([signing_info, service.pack()])
            })
    
            let signature = encodeHMac(signing, signing_info)
            let content = Buffer.concat([new ByteBuf().putString(signature).pack(), signing_info])
            let compressed = zlib.deflateSync(content)
            return `${getVersion()}${Buffer.from(compressed).toString('base64')}`
        }
    
        // Parses known services and retains the original bytes for signature verification.
        from_string(origin_token) {
            // Clear the previous token state so a failed parse cannot reuse its signature or services.
            this.appId = ''
            this.issueTs = 0
            this.expire = 0
            this.salt = 0
            this.services = []
            this.__signature = Buffer.alloc(0)
            this.__signing_info = Buffer.alloc(0)
            this.__parsed = false
    
            if (typeof origin_token !== 'string' || origin_token.length < VERSION_LENGTH) {
                return false
            }
    
            const origin_version = origin_token.substring(0, VERSION_LENGTH)
            if (origin_version !== getVersion()) {
                return false
            }
    
            try {
                const origin_content = origin_token.substring(VERSION_LENGTH)
                const buffer = zlib.inflateSync(Buffer.from(origin_content, 'base64'))
                const bufferReader = new ReadByteBuf(buffer)
    
                this.__signature = Buffer.from(bufferReader.getString())
                this.__signing_info = Buffer.from(bufferReader.pack())
                this.services = []
                this.appId = bufferReader.getString()
                this.issueTs = bufferReader.getUint32()
                this.expire = bufferReader.getUint32()
                this.salt = bufferReader.getUint32()
                const service_count = bufferReader.getUint16()
    
                let remainBuf = bufferReader.pack()
                for (let i = 0; i < service_count; i++) {
                    const bufferReaderService = new ReadByteBuf(remainBuf)
                    const service_type = bufferReaderService.getUint16()
                    const ServiceClass = AccessToken2.kServices[service_type]
                    if (!ServiceClass) {
                        this.__parsed = true
                        return true
                    }
    
                    const service = new ServiceClass()
                    remainBuf = service.unpack(bufferReaderService.pack()).pack()
                    this.add_service(service)
                }
            } catch (error) {
                return false
            }
    
            this.__parsed = true
            return true
        }
    
        // Verifies the signature of a successfully parsed token.
        verifySignature(appCertificate) {
            if (!this.__parsed || this.__signature.length === 0 || this.__signing_info.length === 0
                || !isUuid(this.appId) || !isUuid(appCertificate)) {
                return false
            }
    
            const signature = encodeHMac(this.__signing(appCertificate), this.__signing_info)
            return this.__signature.length === signature.length
                && crypto.timingSafeEqual(this.__signature, signature)
        }
    }
    
    // Returns a SHA-256 HMAC digest.
    var encodeHMac = function (key, message) {
        return crypto.createHmac('sha256', key).update(message).digest()
    }
    
    // Creates a little-endian token buffer writer.
    var ByteBuf = function () {
        var that = {
            buffer: Buffer.alloc(1024),
            position: 0
        }
    
        that.buffer.fill(0)
    
        // Grows the backing buffer when the next value does not fit.
        var ensureCapacity = function (additionalLength) {
            const requiredLength = that.position + additionalLength
            if (requiredLength <= that.buffer.length) {
                return
            }
    
            let capacity = that.buffer.length
            while (capacity < requiredLength) {
                capacity *= 2
            }
    
            const expanded = Buffer.alloc(capacity)
            that.buffer.copy(expanded, 0, 0, that.position)
            that.buffer = expanded
        }
    
        // Returns the bytes written to the buffer.
        that.pack = function () {
            var out = Buffer.alloc(that.position)
            that.buffer.copy(out, 0, 0, out.length)
            return out
        }
    
        // Appends an unsigned 16-bit integer.
        that.putUint16 = function (v) {
            ensureCapacity(2)
            that.buffer.writeUInt16LE(v, that.position)
            that.position += 2
            return that
        }
    
        // Appends an unsigned 32-bit integer.
        that.putUint32 = function (v) {
            ensureCapacity(4)
            that.buffer.writeUInt32LE(v, that.position)
            that.position += 4
            return that
        }
        // Appends a signed 32-bit integer.
        that.putInt32 = function (v) {
            ensureCapacity(4)
            that.buffer.writeInt32LE(v, that.position)
            that.position += 4
            return that
        }
    
        // Appends a signed 16-bit integer.
        that.putInt16 = function (v) {
            ensureCapacity(2)
            that.buffer.writeInt16LE(v, that.position)
            that.position += 2
            return that
        }
    
        // Appends length-prefixed bytes.
        that.putBytes = function (bytes) {
            that.putUint16(bytes.length)
            ensureCapacity(bytes.length)
            bytes.copy(that.buffer, that.position)
            that.position += bytes.length
            return that
        }
    
        // Appends a length-prefixed string.
        that.putString = function (str) {
            return that.putBytes(Buffer.from(str))
        }
    
        // Appends a string map in numeric key order.
        that.putTreeMap = function (map) {
            if (!map) {
                that.putUint16(0)
                return that
            }
    
            that.putUint16(Object.keys(map).length)
            for (var key in map) {
                that.putUint16(key)
                that.putString(map[key])
            }
    
            return that
        }
    
        // Appends an unsigned 32-bit value map in numeric key order.
        that.putTreeMapUInt32 = function (map) {
            if (!map) {
                that.putUint16(0)
                return that
            }
    
            that.putUint16(Object.keys(map).length)
            for (var key in map) {
                that.putUint16(key)
                that.putUint32(map[key])
            }
    
            return that
        }
    
        return that
    }
    
    // Creates a little-endian token buffer reader.
    var ReadByteBuf = function (bytes) {
        var that = {
            buffer: bytes,
            position: 0
        }
    
        // Reads an unsigned 16-bit integer.
        that.getUint16 = function () {
            var ret = that.buffer.readUInt16LE(that.position)
            that.position += 2
            return ret
        }
    
        // Reads an unsigned 32-bit integer.
        that.getUint32 = function () {
            var ret = that.buffer.readUInt32LE(that.position)
            that.position += 4
            return ret
        }
    
        // Reads a signed 16-bit integer.
        that.getInt16 = function () {
            var ret = that.buffer.readUInt16LE(that.position)
            that.position += 2
            return ret
        }
    
        // Reads length-prefixed bytes.
        that.getString = function () {
            var len = that.getUint16()
    
            var out = Buffer.alloc(len)
            that.buffer.copy(out, 0, that.position, that.position + len)
            that.position += len
            return out
        }
    
        // Reads an unsigned 32-bit value map.
        that.getTreeMapUInt32 = function () {
            var map = {}
            var len = that.getUint16()
            for (var i = 0; i < len; i++) {
                var key = that.getUint16()
                var value = that.getUint32()
                map[key] = value
            }
            return map
        }
    
        // Returns unread bytes from the buffer.
        that.pack = function () {
            const length = that.buffer.length - that.position
            const out = Buffer.alloc(length)
            that.buffer.copy(out, 0, that.position)
            return out
        }
    
        return that
    }
    
    AccessToken2.kServices = {}
    AccessToken2.kServices[kApaasServiceType] = ServiceApaas
    AccessToken2.kServices[kChatServiceType] = ServiceChat
    AccessToken2.kServices[kFCdnServiceType] = ServiceFCdn
    AccessToken2.kServices[kFpaServiceType] = ServiceFpa
    AccessToken2.kServices[kRtcServiceType] = ServiceRtc
    AccessToken2.kServices[kRtmServiceType] = ServiceRtm
    AccessToken2.kServices[kRtm2ServiceType] = ServiceRtm2
    AccessToken2.kServices[kStreamingServiceType] = ServiceStreaming
    AccessToken2.kServices[kConvoAIServiceType] = ServiceConvoAI
    AccessToken2.kServices[kSttServiceType] = ServiceStt
    
    module.exports = {
        AccessToken2,
        kApaasServiceType,
        kChatServiceType,
        kConvoAIServiceType,
        kFCdnServiceType,
        kFpaServiceType,
        kRtcServiceType,
        kRtmServiceType,
        kRtm2ServiceType,
        kSttServiceType,
        kStreamingServiceType,
        Rtm2Permissions,
        Service,
        ServiceApaas,
        ServiceChat,
        ServiceConvoAI,
        ServiceFCdn,
        ServiceFpa,
        ServiceRtc,
        ServiceRtm,
        ServiceRtm2,
        ServiceStt,
        ServiceStreaming
    }
    
    return module.exports
})()
const AccessToken = accessTokenExports.AccessToken2
const ServiceRtc = accessTokenExports.ServiceRtc
const ServiceRtm = accessTokenExports.ServiceRtm

const Role = {
    /**
     * RECOMMENDED. Use this role for a voice/video call or a live broadcast, if
     * your scenario does not require authentication for
     * [Co-host](https://docs.agora.io/en/video-calling/get-started/authentication-workflow?#co-host-token-authentication).
     */
    PUBLISHER: 1,

    /**
     * Only use this role if your scenario require authentication for
     * [Co-host](https://docs.agora.io/en/video-calling/get-started/authentication-workflow?#co-host-token-authentication).
     *
     * @note In order for this role to take effect, please contact our support team
     * to enable authentication for Hosting-in for you. Otherwise, Role_Subscriber
     * still has the same privileges as Role_Publisher.
     */
    SUBSCRIBER: 2
}

class RtcTokenBuilder {
    /**
     * Builds an RTC token using an Integer uid.
     * @param {*} appId  The App ID issued to you by Agora.
     * @param {*} appCertificate Certificate of the application that you registered in the Agora Dashboard.
     * @param {*} channelName The unique channel name for the AgoraRTC session in the string format. The string length must be less than 64 bytes. Supported character scopes are:
     * - The 26 lowercase English letters: a to z.
     * - The 26 uppercase English letters: A to Z.
     * - The 10 digits: 0 to 9.
     * - The space.
     * - "!", "#", "$", "%", "&", "(", ")", "+", "-", ":", ";", "<", "=", ".", ">", "?", "@", "[", "]", "^", "_", " {", "}", "|", "~", ",".
     * @param {*} uid User ID. A 32-bit unsigned integer with a value ranging from 1 to (2^32-1).
     * @param {*} role See #userRole.
     * - Role.PUBLISHER; RECOMMENDED. Use this role for a voice/video call or a live broadcast.
     * - Role.SUBSCRIBER: ONLY use this role if your live-broadcast scenario requires authentication for [Co-host](https://docs.agora.io/en/video-calling/get-started/authentication-workflow?#co-host-token-authentication). In order for this role to take effect, please contact our support team to enable authentication for Co-host for you. Otherwise, Role_Subscriber still has the same privileges as Role_Publisher.
     * @param {*} tokenExpire represented by the number of seconds elapsed since now. If, for example, you
     * want to access the Agora Service within 10 minutes after the token is generated, set tokenExpire as
     * 600(seconds). This is the whole token expiration. The whole token is invalid after this time, even if a
     * privilege expiration time is later.
     * @param {*} privilegeExpire represented by the number of seconds elapsed since now. If, for example, you
     * want to enable your privilege for 10 minutes, set privilegeExpire as 600(seconds). This value must not
     * exceed the token expiration value; otherwise, the privilege is limited by the token expiration time.
     * @return The RTC Token.
     */
    static buildTokenWithUid(appId, appCertificate, channelName, uid, role, tokenExpire, privilegeExpire = 0) {
        return this.buildTokenWithUserAccount(
            appId,
            appCertificate,
            channelName,
            uid,
            role,
            tokenExpire,
            privilegeExpire
        )
    }

    /**
     * Builds an RTC token with account.
     * @param {*} appId  The App ID issued to you by Agora.
     * @param {*} appCertificate Certificate of the application that you registered in the Agora Dashboard.
     * @param {*} channelName The unique channel name for the AgoraRTC session in the string format. The string length must be less than 64 bytes. Supported character scopes are:
     * - The 26 lowercase English letters: a to z.
     * - The 26 uppercase English letters: A to Z.
     * - The 10 digits: 0 to 9.
     * - The space.
     * - "!", "#", "$", "%", "&", "(", ")", "+", "-", ":", ";", "<", "=", ".", ">", "?", "@", "[", "]", "^", "_", " {", "}", "|", "~", ",".
     * @param {*} account The user account.
     * @param {*} role See #userRole.
     * - Role.PUBLISHER; RECOMMENDED. Use this role for a voice/video call or a live broadcast.
     * - Role.SUBSCRIBER: ONLY use this role if your live-broadcast scenario requires authentication for [Co-host](https://docs.agora.io/en/video-calling/get-started/authentication-workflow?#co-host-token-authentication). In order for this role to take effect, please contact our support team to enable authentication for Co-host for you. Otherwise, Role_Subscriber still has the same privileges as Role_Publisher.
     * @param {*} tokenExpire represented by the number of seconds elapsed since now. If, for example, you
     * want to access the Agora Service within 10 minutes after the token is generated, set tokenExpire as
     * 600(seconds). This is the whole token expiration. The whole token is invalid after this time, even if a
     * privilege expiration time is later.
     * @param {*} privilegeExpire represented by the number of seconds elapsed since now. If, for example, you
     * want to enable your privilege for 10 minutes, set privilegeExpire as 600(seconds). This value must not
     * exceed the token expiration value; otherwise, the privilege is limited by the token expiration time.
     * @return The RTC Token.
     */
    static buildTokenWithUserAccount(
        appId,
        appCertificate,
        channelName,
        account,
        role,
        tokenExpire,
        privilegeExpire = 0
    ) {
        let token = new AccessToken(appId, appCertificate, 0, tokenExpire)

        let serviceRtc = new ServiceRtc(channelName, account)
        serviceRtc.add_privilege(ServiceRtc.kPrivilegeJoinChannel, privilegeExpire)
        if (role == Role.PUBLISHER) {
            serviceRtc.add_privilege(ServiceRtc.kPrivilegePublishAudioStream, privilegeExpire)
            serviceRtc.add_privilege(ServiceRtc.kPrivilegePublishVideoStream, privilegeExpire)
            serviceRtc.add_privilege(ServiceRtc.kPrivilegePublishDataStream, privilegeExpire)
        }
        token.add_service(serviceRtc)

        return token.build()
    }

    /**
     * Generates an RTC token with the specified privilege.
     *
     * This method supports generating a token with the following privileges:
     * - Joining an RTC channel.
     * - Publishing audio in an RTC channel.
     * - Publishing video in an RTC channel.
     * - Publishing data streams in an RTC channel.
     *
     * The privileges for publishing audio, video, and data streams in an RTC channel apply only if you have
     * enabled co-host authentication.
     *
     * A user can have multiple privileges. Each privilege is valid for a maximum of 24 hours.
     * The SDK triggers the onTokenPrivilegeWillExpire and onRequestToken callbacks when the token is about to expire
     * or has expired. The callbacks do not report the specific privilege affected, and you need to maintain
     * the respective timestamp for each privilege in your app logic. After receiving the callback, you need
     * to generate a new token, and then call renewToken to pass the new token to the SDK, or call joinChannel to re-join
     * the channel.
     *
     * @note
     * Agora recommends setting a reasonable timestamp for each privilege according to your scenario.
     * Suppose the expiration timestamp for joining the channel is set earlier than that for publishing audio.
     * When the token for joining the channel expires, the user is immediately kicked off the RTC channel
     * and cannot publish any audio stream, even though the timestamp for publishing audio has not expired.
     *
     * @param appId The App ID of your Agora project.
     * @param appCertificate The App Certificate of your Agora project.
     * @param channelName The unique channel name for the Agora RTC session in string format. The string length must be less than 64 bytes. The channel name may contain the following characters:
     * - All lowercase English letters: a to z.
     * - All uppercase English letters: A to Z.
     * - All numeric characters: 0 to 9.
     * - The space character.
     * - "!", "#", "$", "%", "&", "(", ")", "+", "-", ":", ";", "<", "=", ".", ">", "?", "@", "[", "]", "^", "_", " {", "}", "|", "~", ",".
     * @param uid The user ID. A 32-bit unsigned integer with a value range from 1 to (2^32 - 1). It must be unique. Set uid as 0, if you do not want to authenticate the user ID, that is, any uid from the app client can join the channel.
     * @param tokenExpire represented by the number of seconds elapsed since now. If, for example, you want to access the
     * Agora Service within 10 minutes after the token is generated, set tokenExpire as 600(seconds). This is
     * the whole token expiration. The whole token is invalid after this time, even if a privilege expiration
     * time is later.
     * @param joinChannelPrivilegeExpire represented by the number of seconds elapsed since now.
     * If, for example, you want to join channel and expect stay in the channel for 10 minutes, set
     * joinChannelPrivilegeExpire as 600(seconds). This value must not exceed the token expiration value;
     * otherwise, the privilege is limited by the token expiration time.
     * @param pubAudioPrivilegeExpire represented by the number of seconds elapsed since now.
     * If, for example, you want to enable publish audio privilege for 10 minutes, set pubAudioPrivilegeExpire
     * as 600(seconds). This value must not exceed the token expiration value; otherwise, the privilege is
     * limited by the token expiration time.
     * @param pubVideoPrivilegeExpire represented by the number of seconds elapsed since now.
     * If, for example, you want to enable publish video privilege for 10 minutes, set pubVideoPrivilegeExpire
     * as 600(seconds). This value must not exceed the token expiration value; otherwise, the privilege is
     * limited by the token expiration time.
     * @param pubDataStreamPrivilegeExpire represented by the number of seconds elapsed since now.
     * If, for example, you want to enable publish data stream privilege for 10 minutes, set
     * pubDataStreamPrivilegeExpire as 600(seconds). This value must not exceed the token expiration value;
     * otherwise, the privilege is limited by the token expiration time.
     * @return The RTC Token
     */
    static buildTokenWithUidAndPrivilege(
        appId,
        appCertificate,
        channelName,
        uid,
        tokenExpire,
        joinChannelPrivilegeExpire,
        pubAudioPrivilegeExpire,
        pubVideoPrivilegeExpire,
        pubDataStreamPrivilegeExpire
    ) {
        return this.BuildTokenWithUserAccountAndPrivilege(
            appId,
            appCertificate,
            channelName,
            uid,
            tokenExpire,
            joinChannelPrivilegeExpire,
            pubAudioPrivilegeExpire,
            pubVideoPrivilegeExpire,
            pubDataStreamPrivilegeExpire
        )
    }

    /**
     * Generates an RTC token with the specified privilege.
     *
     * This method supports generating a token with the following privileges:
     * - Joining an RTC channel.
     * - Publishing audio in an RTC channel.
     * - Publishing video in an RTC channel.
     * - Publishing data streams in an RTC channel.
     *
     * The privileges for publishing audio, video, and data streams in an RTC channel apply only if you have
     * enabled co-host authentication.
     *
     * A user can have multiple privileges. Each privilege is valid for a maximum of 24 hours.
     * The SDK triggers the onTokenPrivilegeWillExpire and onRequestToken callbacks when the token is about to expire
     * or has expired. The callbacks do not report the specific privilege affected, and you need to maintain
     * the respective timestamp for each privilege in your app logic. After receiving the callback, you need
     * to generate a new token, and then call renewToken to pass the new token to the SDK, or call joinChannel to re-join
     * the channel.
     *
     * @note
     * Agora recommends setting a reasonable timestamp for each privilege according to your scenario.
     * Suppose the expiration timestamp for joining the channel is set earlier than that for publishing audio.
     * When the token for joining the channel expires, the user is immediately kicked off the RTC channel
     * and cannot publish any audio stream, even though the timestamp for publishing audio has not expired.
     *
     * @param appId The App ID of your Agora project.
     * @param appCertificate The App Certificate of your Agora project.
     * @param channelName The unique channel name for the Agora RTC session in string format. The string length must be less than 64 bytes. The channel name may contain the following characters:
     * - All lowercase English letters: a to z.
     * - All uppercase English letters: A to Z.
     * - All numeric characters: 0 to 9.
     * - The space character.
     * - "!", "#", "$", "%", "&", "(", ")", "+", "-", ":", ";", "<", "=", ".", ">", "?", "@", "[", "]", "^", "_", " {", "}", "|", "~", ",".
     * @param userAccount The user account.
     * @param tokenExpire represented by the number of seconds elapsed since now. If, for example, you want to access the
     * Agora Service within 10 minutes after the token is generated, set tokenExpire as 600(seconds). This is
     * the whole token expiration. The whole token is invalid after this time, even if a privilege expiration
     * time is later.
     * @param joinChannelPrivilegeExpire represented by the number of seconds elapsed since now.
     * If, for example, you want to join channel and expect stay in the channel for 10 minutes, set
     * joinChannelPrivilegeExpire as 600(seconds). This value must not exceed the token expiration value;
     * otherwise, the privilege is limited by the token expiration time.
     * @param pubAudioPrivilegeExpire represented by the number of seconds elapsed since now.
     * If, for example, you want to enable publish audio privilege for 10 minutes, set pubAudioPrivilegeExpire
     * as 600(seconds). This value must not exceed the token expiration value; otherwise, the privilege is
     * limited by the token expiration time.
     * @param pubVideoPrivilegeExpire represented by the number of seconds elapsed since now.
     * If, for example, you want to enable publish video privilege for 10 minutes, set pubVideoPrivilegeExpire
     * as 600(seconds). This value must not exceed the token expiration value; otherwise, the privilege is
     * limited by the token expiration time.
     * @param pubDataStreamPrivilegeExpire represented by the number of seconds elapsed since now.
     * If, for example, you want to enable publish data stream privilege for 10 minutes, set
     * pubDataStreamPrivilegeExpire as 600(seconds). This value must not exceed the token expiration value;
     * otherwise, the privilege is limited by the token expiration time.
     * @return The RTC Token.
     */
    static BuildTokenWithUserAccountAndPrivilege(
        appId,
        appCertificate,
        channelName,
        account,
        tokenExpire,
        joinChannelPrivilegeExpire,
        pubAudioPrivilegeExpire,
        pubVideoPrivilegeExpire,
        pubDataStreamPrivilegeExpire
    ) {
        let token = new AccessToken(appId, appCertificate, 0, tokenExpire)

        let serviceRtc = new ServiceRtc(channelName, account)
        serviceRtc.add_privilege(ServiceRtc.kPrivilegeJoinChannel, joinChannelPrivilegeExpire)
        serviceRtc.add_privilege(ServiceRtc.kPrivilegePublishAudioStream, pubAudioPrivilegeExpire)
        serviceRtc.add_privilege(ServiceRtc.kPrivilegePublishVideoStream, pubVideoPrivilegeExpire)
        serviceRtc.add_privilege(ServiceRtc.kPrivilegePublishDataStream, pubDataStreamPrivilegeExpire)
        token.add_service(serviceRtc)

        return token.build()
    }

    /**
     * Build an RTC and RTM token with account.
     * @param {*} appId  The App ID issued to you by Agora.
     * @param {*} appCertificate Certificate of the application that you registered in the Agora Dashboard.
     * @param {*} channelName The unique channel name for the AgoraRTC session in the string format. The string length must be less than 64 bytes. Supported character scopes are:
     * - The 26 lowercase English letters: a to z.
     * - The 26 uppercase English letters: A to Z.
     * - The 10 digits: 0 to 9.
     * - The space.
     * - "!", "#", "$", "%", "&", "(", ")", "+", "-", ":", ";", "<", "=", ".", ">", "?", "@", "[", "]", "^", "_", " {", "}", "|", "~", ",".
     * @param {*} account The user account.
     * @param {*} role See #userRole.
     * - Role.PUBLISHER; RECOMMENDED. Use this role for a voice/video call or a live broadcast.
     * - Role.SUBSCRIBER: ONLY use this role if your live-broadcast scenario requires authentication for [Co-host](https://docs.agora.io/en/video-calling/get-started/authentication-workflow?#co-host-token-authentication). In order for this role to take effect, please contact our support team to enable authentication for Co-host for you. Otherwise, Role_Subscriber still has the same privileges as Role_Publisher.
     * @param {*} tokenExpire represented by the number of seconds elapsed since now. If, for example, you
     * want to access the Agora Service within 10 minutes after the token is generated, set tokenExpire as
     * 600(seconds). This is the whole token expiration. The whole token is invalid after this time, even if a
     * privilege expiration time is later.
     * @param {*} privilegeExpire represented by the number of seconds elapsed since now. If, for example, you
     * want to enable your privilege for 10 minutes, set privilegeExpire as 600(seconds). This value must not
     * exceed the token expiration value; otherwise, the privilege is limited by the token expiration time.
     * @return The RTC and RTM Token.
     */
    static buildTokenWithRtm(appId, appCertificate, channelName, account, role, tokenExpire, privilegeExpire = 0) {
        let token = new AccessToken(appId, appCertificate, 0, tokenExpire)

        let serviceRtc = new ServiceRtc(channelName, account)
        serviceRtc.add_privilege(ServiceRtc.kPrivilegeJoinChannel, privilegeExpire)
        if (role == Role.PUBLISHER) {
            serviceRtc.add_privilege(ServiceRtc.kPrivilegePublishAudioStream, privilegeExpire)
            serviceRtc.add_privilege(ServiceRtc.kPrivilegePublishVideoStream, privilegeExpire)
            serviceRtc.add_privilege(ServiceRtc.kPrivilegePublishDataStream, privilegeExpire)
        }
        token.add_service(serviceRtc)

        let serviceRtm = new ServiceRtm(account)
        serviceRtm.add_privilege(ServiceRtm.kPrivilegeLogin, tokenExpire)
        token.add_service(serviceRtm)

        return token.build()
    }

    /**
     * Build an RTC and RTM token with account.
     * @param {*} appId  The App ID issued to you by Agora.
     * @param {*} appCertificate Certificate of the application that you registered in the Agora Dashboard.
     * @param {*} channelName The unique channel name for the AgoraRTC session in the string format. The string length must be less than 64 bytes. Supported character scopes are:
     * - The 26 lowercase English letters: a to z.
     * - The 26 uppercase English letters: A to Z.
     * - The 10 digits: 0 to 9.
     * - The space.
     * - "!", "#", "$", "%", "&", "(", ")", "+", "-", ":", ";", "<", "=", ".", ">", "?", "@", "[", "]", "^", "_", " {", "}", "|", "~", ",".
     * @param {*} rtcAccount The RTC user's account, max length is 255 Bytes.
     * @param {*} rtcRole See #userRole.
     * - Role.PUBLISHER; RECOMMENDED. Use this role for a voice/video call or a live broadcast.
     * - Role.SUBSCRIBER: ONLY use this role if your live-broadcast scenario requires authentication for [Co-host](https://docs.agora.io/en/video-calling/get-started/authentication-workflow?#co-host-token-authentication). In order for this role to take effect, please contact our support team to enable authentication for Co-host for you. Otherwise, Role_Subscriber still has the same privileges as Role_Publisher.
     * @param {*} rtcTokenExpire represented by the number of seconds elapsed since now. If, for example, you
     * want to access the Agora Service within 10 minutes after the token is generated, set rtcTokenExpire as
     * 600(seconds). This is the whole token expiration. The whole token is invalid after this time, even if a
     * privilege expiration time is later.
     * @param {*} joinChannelPrivilegeExpire represented by the number of seconds elapsed since now.
     * If, for example, you want to join channel and expect stay in the channel for 10 minutes, set
     * joinChannelPrivilegeExpire as 600(seconds). This value must not exceed the token expiration value;
     * otherwise, the privilege is limited by the token expiration time.
     * @param {*} pubAudioPrivilegeExpire represented by the number of seconds elapsed since now.
     * If, for example, you want to enable publish audio privilege for 10 minutes, set pubAudioPrivilegeExpire
     * as 600(seconds). This value must not exceed the token expiration value; otherwise, the privilege is
     * limited by the token expiration time.
     * @param {*} pubVideoPrivilegeExpire represented by the number of seconds elapsed since now.
     * If, for example, you want to enable publish video privilege for 10 minutes, set pubVideoPrivilegeExpire
     * as 600(seconds). This value must not exceed the token expiration value; otherwise, the privilege is
     * limited by the token expiration time.
     * @param {*} pubDataStreamPrivilegeExpire represented by the number of seconds elapsed since now.
     * If, for example, you want to enable publish data stream privilege for 10 minutes, set
     * pubDataStreamPrivilegeExpire as 600(seconds). This value must not exceed the token expiration value;
     * otherwise, the privilege is limited by the token expiration time.
     * @param {*} rtmUserId: The RTM user's account, max length is 255 Bytes.
     * @param {*} rtmTokenExpire: represented by the number of seconds elapsed since now. If, for example,
     * you want to access the Agora Service within 10 minutes after the token is generated, set rtmTokenExpire
     * as 600(seconds). This value must not exceed the RTC token expiration value; otherwise, the RTM login
     * privilege is limited by the token expiration time.
     * * @return The RTC and RTM Token.
     */
    static buildTokenWithRtm2(
        appId,
        appCertificate,
        channelName,
        rtcAccount,
        rtcRole,
        rtcTokenExpire,
        joinChannelPrivilegeExpire,
        pubAudioPrivilegeExpire,
        pubVideoPrivilegeExpire,
        pubDataStreamPrivilegeExpire,
        rtmUserId,
        rtmTokenExpire
    ) {
        let token = new AccessToken(appId, appCertificate, 0, rtcTokenExpire)

        let serviceRtc = new ServiceRtc(channelName, rtcAccount)
        serviceRtc.add_privilege(ServiceRtc.kPrivilegeJoinChannel, joinChannelPrivilegeExpire)
        if (rtcRole == Role.PUBLISHER) {
            serviceRtc.add_privilege(ServiceRtc.kPrivilegePublishAudioStream, pubAudioPrivilegeExpire)
            serviceRtc.add_privilege(ServiceRtc.kPrivilegePublishVideoStream, pubVideoPrivilegeExpire)
            serviceRtc.add_privilege(ServiceRtc.kPrivilegePublishDataStream, pubDataStreamPrivilegeExpire)
        }
        token.add_service(serviceRtc)

        let serviceRtm = new ServiceRtm(rtmUserId)
        serviceRtm.add_privilege(ServiceRtm.kPrivilegeLogin, rtmTokenExpire)
        token.add_service(serviceRtm)

        return token.build()
    }
}

module.exports.RtcTokenBuilder = RtcTokenBuilder
module.exports.Role = Role
